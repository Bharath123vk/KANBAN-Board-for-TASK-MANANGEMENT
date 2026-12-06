import { lazy, Suspense, useEffect, useState } from "react";
import { useToast } from "../../components/toast";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  Columns3,
  Users,
  PieChart,
  Plus,
  Inbox,
  LogOut,
  PanelLeft,
  ChevronRight,
  X,
  Check,
  Layers3,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";
import { access, signedIn, signedOut } from "./state";
import { MemberPanel } from "./Members";
const Board = lazy(() =>
  import("../tasks/Board").then((module) => ({ default: module.Board })),
);
import { subscribeWorkspace } from "../tasks/live";
import { Brand, Feedback, Modal } from "../../components/UI";
const Analytics = lazy(() => import("../tasks/Analytics"));

export function SessionPage({ mode }) {
  const dispatch = useDispatch(),
    token = useSelector((s) => s.auth.token);
  const [submit, result] = access.useSessionMutation(),
    [show, setShow] = useState(false);
  if (token) return <Navigate to="/workspaces" replace />;
  const register = mode === "register";
  return (
    <main className="auth-layout">
      <section className="auth-art">
        <Brand />
        <div className="artwork" aria-hidden="true">
          <div className="orbit o1" />
          <div className="orbit o2" />
          <div className="orbit o3" />
          <div className="tile back" />
          <div className="tile middle" />
          <div className="tile front">
            <Layers3 strokeWidth={1.4} />
          </div>
          <div className="art-check">
            <Check />
          </div>
        </div>
        <div className="workflow">
          <span>Pending</span>
          <i />
          <span>In Progress</span>
          <i />
          <span>Completed</span>
        </div>
      </section>
      <section className="auth-side">
        <div className="mobile-brand">
          <Brand />
        </div>
        <div className="auth-form">
          <span className="auth-symbol">
            <Layers3 />
          </span>
          <h1>{register ? "Create your account" : "Welcome back"}</h1>
          <p>
            {register
              ? "Create a TaskFlow account to join your workspace."
              : "Sign in to your TaskFlow workspace."}
          </p>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await submit({
                mode,
                ...Object.fromEntries(new FormData(e.currentTarget)),
              });
              if (r.data) dispatch(signedIn(r.data.token));
            }}
          >
            <label>
              Email address
              <div className="input-icon">
                <Mail />
                <input
                  name="email"
                  type="email"
                  placeholder="you@company.com"
                  required
                  autoComplete="email"
                />
              </div>
            </label>
            <label>
              Password
              <div className="input-icon">
                <LockKeyhole />
                <input
                  name="password"
                  type={show ? "text" : "password"}
                  placeholder={
                    register ? "At least 8 characters" : "Enter your password"
                  }
                  required
                  minLength={register ? 8 : 1}
                  autoComplete={register ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            <Feedback results={[result]} />
            <button className="primary auth-submit" disabled={result.isLoading}>
              {register ? "Create account" : "Sign in"}
              <ArrowRight size={17} />
            </button>
          </form>
          <p className="auth-link">
            {register ? "Already have an account?" : "New to TaskFlow?"}{" "}
            <Link to={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
export function WorkspacePage() {
  return useSelector((s) => s.auth.token) ? (
    <WorkspaceShell />
  ) : (
    <Navigate to="/login" replace />
  );
}
function WorkspaceShell() {
  const { id, view = "board" } = useParams(),
    navigate = useNavigate(),
    dispatch = useDispatch(),
    notify = useToast();
  const token = useSelector((s) => s.auth.token);
  const list = access.useWorkspacesQuery(),
    inbox = access.useInvitationsQuery(undefined, { pollingInterval: 30000 });
  const [create, created] = access.useCreateMutation(),
    [accept, accepted] = access.useAcceptMutation();
  const [drawer, setDrawer] = useState(false),
    [dialog, setDialog] = useState(null);
  const selected = list.data?.find((w) => w.id === id);
  const members = access.useMembersQuery(id, { skip: !selected });
  const activeId = selected?.id;
  useEffect(() => {
    if (activeId) return dispatch(subscribeWorkspace(activeId, token));
  }, [activeId, dispatch, token]);
  useEffect(() => {
    if (!id && list.data?.length)
      navigate("/workspaces/" + list.data[0].id, { replace: true });
  }, [id, list.data, navigate]);
  useEffect(() => {
    setDrawer(false);
  }, [id, view]);
  useEffect(() => {
    if (!drawer) return;
    const opener = document.activeElement;
    document.querySelector(".close-nav")?.focus();
    const close = (e) => {
      if (e.key === "Escape") setDrawer(false);
    };
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("keydown", close);
      opener?.focus();
    };
  }, [drawer]);
  const nav = [
    ["board", "Task board", Columns3],
    ["analytics", "Analytics", PieChart],
    ["members", "Members", Users],
  ];
  function open(which) {
    setDialog(which);
    setDrawer(false);
  }
  return (
    <div className="shell">
      {drawer && (
        <button
          className="backdrop"
          aria-label="Close navigation"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside className={drawer ? "sidebar open" : "sidebar"}>
        <Brand />
        <button
          className="close-nav icon"
          aria-label="Close navigation"
          onClick={() => setDrawer(false)}
        >
          <X />
        </button>
        <label className="nav-label" htmlFor="workspace-select">
          Workspace
        </label>
        <select
          id="workspace-select"
          value={selected?.id || ""}
          onChange={(e) => navigate("/workspaces/" + e.target.value)}
        >
          <option value="" disabled>
            Select workspace
          </option>
          {list.data?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <nav aria-label="Workspace navigation">
          {nav.map(([path, label, Icon]) => (
            <Link
              key={path}
              className={view === path ? "active" : ""}
              aria-current={view === path ? "page" : undefined}
              to={selected ? "/workspaces/" + id + "/" + path : "/workspaces"}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <hr />
        <button className="side-link" onClick={() => open("inbox")}>
          <Inbox size={18} /> Invitations{" "}
          {inbox.data?.length > 0 && <b>{inbox.data.length}</b>}
        </button>
        <button className="side-link" onClick={() => open("create")}>
          <Plus size={18} /> New workspace
        </button>
        <button
          className="side-link signout"
          onClick={() => dispatch(signedOut())}
        >
          <LogOut size={17} /> Sign out
        </button>
      </aside>
      <main className="main" inert={drawer}>
        <header className="topbar">
          <button
            className="menu icon"
            aria-label="Open navigation"
            onClick={() => setDrawer(true)}
          >
            <PanelLeft />
          </button>
          <Layers3 size={16} />
          <span>{selected?.name || "Workspaces"}</span>
          <ChevronRight size={14} />
          <strong>{nav.find((n) => n[0] === view)?.[1] || "Workspace"}</strong>
          {selected && <span className="role">{selected.role}</span>}
        </header>
        <div className="content">
          <Feedback results={[list, members]} />
          {list.isLoading ? (
            <p>Loading workspaces…</p>
          ) : selected ? (
            view === "members" ? (
              <MemberPanel workspace={selected} />
            ) : view === "analytics" ? (
              <Suspense fallback={<p>Loading analytics…</p>}>
                <Analytics members={members.currentData || []} />
              </Suspense>
            ) : (
              <Suspense fallback={<p>Loading board…</p>}>
                <Board
                  key={id}
                  workspace={selected}
                  members={members.currentData || []}
                />
              </Suspense>
            )
          ) : (
            <section className="welcome">
              <span className="auth-symbol">
                <Layers3 />
              </span>
              <h1>{id ? "Workspace unavailable" : "Create a workspace"}</h1>
              <p>
                {id
                  ? "Choose a workspace from the sidebar."
                  : "Organize your tasks and invite your team."}
              </p>
              <button className="primary" onClick={() => open("create")}>
                <Plus size={17} />
                New workspace
              </button>
              <button onClick={() => open("inbox")}>View invitations</button>
            </section>
          )}
        </div>
      </main>
      {dialog === "create" && (
        <Modal title="New workspace" onClose={() => setDialog(null)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await create(new FormData(e.currentTarget).get("name"));
              if (r.data) {
                setDialog(null);
                navigate("/workspaces/" + r.data.id);
                notify("Workspace created");
              }
            }}
          >
            <label>
              Workspace name
              <input
                name="name"
                required
                autoFocus
                maxLength={200}
                placeholder="Team or project name"
              />
            </label>
            <Feedback results={[created]} />
            <button className="primary" disabled={created.isLoading}>
              Create workspace
            </button>
          </form>
        </Modal>
      )}
      {dialog === "inbox" && (
        <Modal title="Invitations" onClose={() => setDialog(null)}>
          <Feedback results={[inbox, accepted]} />
          {inbox.isLoading ? (
            <p>Loading invitations…</p>
          ) : !inbox.data?.length ? (
            <p>No pending invitations.</p>
          ) : (
            inbox.data.map((item) => (
              <div className="invite-row" key={item.id}>
                <span>
                  {item.workspace?.name} · {item.role}
                </span>
                <button
                  className="primary"
                  onClick={async () => {
                    const r = await accept(item.id);
                    if (r.data) {
                      setDialog(null);
                      navigate("/workspaces/" + item.workspaceId);
                      notify("Invitation accepted");
                    }
                  }}
                >
                  Accept
                </button>
              </div>
            ))
          )}
        </Modal>
      )}
    </div>
  );
}
