import { useEffect } from "react";
import { Provider, useDispatch, useSelector } from "react-redux";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { store, checkHealth } from "./app/store";

import { SessionPage, WorkspacePage } from "./features/access/Pages";

import { ToastProvider } from "./components/UI";

function ServiceStatus() {
  const dispatch = useDispatch();
  const status = useSelector((state) => state.health.status);
  useEffect(() => {
    dispatch(checkHealth());
  }, [dispatch]);
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-3xl font-semibold">Kanban workspace</h1>
      <p className="my-4" role="status">
        Service status: {status}
      </p>
      <button
        className="rounded bg-slate-800 px-4 py-2 text-white"
        onClick={() => dispatch(checkHealth())}
      >
        Check connection
      </button>
    </main>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <BrowserRouter>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/workspaces" replace />} />
            <Route path="/health" element={<ServiceStatus />} />
            <Route
              path="/login"
              element={<SessionPage key="login" mode="login" />}
            />
            <Route
              path="/register"
              element={<SessionPage key="register" mode="register" />}
            />
            <Route path="/workspaces/:id?/:view?" element={<WorkspacePage />} />
            <Route path="*" element={<Navigate to="/workspaces" replace />} />
          </Routes>
        </ToastProvider>
      </BrowserRouter>
    </Provider>
  );
}
