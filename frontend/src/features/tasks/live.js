import { createSlice } from "@reduxjs/toolkit";
import { io } from "socket.io-client";
import axios from "axios";
import { request } from "./api";
import { access, signedOut } from "../access/state";

const empty = {
  workspaceId: null,
  revision: -1,
  tasks: {},
  status: "connecting",
  move: null,
};
const live = createSlice({
  name: "liveTasks",
  initialState: empty,
  reducers: {
    opened: (_state, { payload }) => ({ ...empty, workspaceId: payload }),
    closed: () => empty,
    status: (state, { payload }) => {
      state.status = payload;
    },
    moving: (state, { payload }) => {
      state.move = payload;
    },
    settled: (state, { payload }) => {
      if (state.move?.key === payload) state.move = null;
    },
    snapshot: (state, { payload }) => {
      if (
        state.workspaceId !== payload.workspaceId ||
        payload.revision < state.revision
      )
        return;
      state.revision = payload.revision;
      state.tasks = Object.fromEntries(
        payload.tasks.map((task) => [task.id, task]),
      );
      state.status = "connected";
    },
    changed: (state, { payload: { name, event } }) => {
      if (
        event.workspaceId !== state.workspaceId ||
        event.revision !== state.revision + 1
      )
        return;
      const { changedPositions, revision, ...task } = event;
      if (name === "task_deleted") delete state.tasks[task.id];
      else state.tasks[task.id] = { ...state.tasks[task.id], ...task };
      for (const peer of changedPositions) {
        if (state.tasks[peer.id]) Object.assign(state.tasks[peer.id], peer);
      }
      state.revision = revision;
    },
  },
  extraReducers: (builder) => builder.addCase(signedOut, () => empty),
});
export const liveReducer = live.reducer;
const actions = live.actions;

// A fresh subscription is established before reading a snapshot. Queue changes
// during that read and replay only revisions newer than the snapshot.
export const subscribeWorkspace =
  (workspaceId, token) => (dispatch, getState) => {
    const socket = io({ auth: { token }, autoConnect: false, forceNew: true });
    let generation = 0;
    let disposed = false;
    let syncing = false;
    let pending = [];
    let timer;
    let controller;
    dispatch(actions.opened(workspaceId));

    function refreshAnalytics() {
      dispatch(access.util.invalidateTags([{ type: "Analytics", id: workspaceId }]));
    }
    function clear() {
      generation++;
      clearTimeout(timer);
      controller?.abort();
      pending = [];
      syncing = false;
    }
    function denied(status) {
      clear();
      socket.disconnect();
      dispatch(actions.closed());
      if (status === 401) dispatch(signedOut());
      else dispatch(access.util.invalidateTags(["Workspace"]));
    }
    async function snapshot() {
      if (disposed || !socket.connected || syncing) return;
      clearTimeout(timer);
      const current = generation;
      syncing = true;
      controller = new AbortController();
      try {
        const response = await axios.get(
          "/api/workspaces/" + workspaceId + "/tasks",
          {
            headers: { Authorization: "Bearer " + token },
            signal: controller.signal,
            timeout: 10000,
          },
        );
        if (current !== generation) return;
        dispatch(
          actions.snapshot({
            workspaceId,
            tasks: response.data,
            revision: Number(response.headers["x-workspace-revision"]),
          }),
        );
        refreshAnalytics();
        syncing = false;
        const buffered = pending;
        pending = [];
        for (const item of buffered) receive(item);
      } catch (error) {
        if (current !== generation) return;
        syncing = false;
        if ([401, 403, 404].includes(error.response?.status))
          return denied(error.response.status);
        dispatch(actions.status("reconnecting"));
        timer = setTimeout(snapshot, 1000);
      }
    }
    function receive(item) {
      const revision = getState().liveTasks.revision;
      if (
        item.event.workspaceId !== workspaceId ||
        item.event.revision <= revision
      )
        return;
      if (syncing || item.event.revision !== revision + 1) {
        pending.push(item);
        if (!syncing) snapshot();
      } else {
        dispatch(actions.changed(item));
        refreshAnalytics();
      }
    }
    function join() {
      const current = generation;
      socket
        .timeout(5000)
        .emit("join_workspace", { workspaceId }, (error, reply) => {
          if (current !== generation || disposed) return;
          if (error || reply?.status >= 500) {
            timer = setTimeout(join, 1000);
            return;
          }
          if (!reply?.ok) return denied(reply?.status);
          snapshot();
        });
    }
    socket.on("connect", join);
    socket.on("disconnect", (reason) => {
      clear();
      if (disposed) return;
      if (reason === "io server disconnect") return denied(401);
      dispatch(actions.status("reconnecting"));
    });
    socket.on("connect_error", (error) => {
      if (error.data?.status === 401) denied(401);
      else dispatch(actions.status("reconnecting"));
    });
    for (const name of ["task_created", "task_updated", "task_deleted"]) {
      socket.on(name, (event) => receive({ name, event }));
    }
    socket.on("workspace_changed", () => {
      clear();
      snapshot();
      dispatch(access.util.invalidateTags(["Workspace"]));
    });
    socket.on("workspace_removed", () => denied(403));
    socket.connect();
    return () => {
      disposed = true;
      clear();
      if (socket.connected) socket.emit("leave_workspace", { workspaceId });
      socket.removeAllListeners();
      socket.disconnect();
      dispatch(actions.closed());
    };
  };

export const refreshTasks = (workspaceId) => async (dispatch, getState) => {
  const token = getState().auth.token;
  const res = await request(
    token,
    "get",
    "/workspaces/" + workspaceId + "/tasks",
  );
  if (getState().auth.token === token)
    dispatch(
      actions.snapshot({
        workspaceId,
        tasks: res.data,
        revision: Number(res.headers["x-workspace-revision"]),
      }),
    );
};

export const moveTask =
  (workspaceId, id, status, order) => async (dispatch, getState) => {
    if (getState().liveTasks.move) return;
    const key = crypto.randomUUID();
    dispatch(actions.moving({ key, id, status, order }));
    try {
      const response = await request(
        getState().auth.token,
        "put",
        "/tasks/" + id,
        { status, order },
      );
      if (
        getState().liveTasks.workspaceId === workspaceId &&
        getState().liveTasks.revision <
          Number(response.headers["x-workspace-revision"])
      ) {
        await dispatch(refreshTasks(workspaceId));
      }
    } catch (error) {
      dispatch(actions.settled(key));
      if (getState().liveTasks.workspaceId === workspaceId)
        dispatch(refreshTasks(workspaceId)).catch(() => {});
      throw error;
    } finally {
      dispatch(actions.settled(key));
    }
  };
