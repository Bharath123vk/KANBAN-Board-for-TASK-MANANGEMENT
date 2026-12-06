import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { subscribeWorkspace } from './live';

export function LiveTasks({ workspaceId }) {
  const dispatch = useDispatch();
  const token = useSelector(state => state.auth.token);
  const live = useSelector(state => state.liveTasks);
  useEffect(() => dispatch(subscribeWorkspace(workspaceId, token)), [dispatch, workspaceId, token]);
  if (live.workspaceId !== workspaceId) return null;
  return <section><h3>Tasks</h3>
    {live.status !== 'connected' && <p role="status">{live.status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}</p>}
    {live.status === 'connected' && !Object.keys(live.tasks).length && <p>No tasks yet.</p>}
    {['Pending','Processing','Done'].map(status => {
      const tasks = Object.values(live.tasks).filter(task => task.status === status).sort((a,b) => a.order - b.order);
      return tasks.length > 0 && <div key={status}><h4>{status}</h4><ol>{tasks.map(task => <li key={task.id}>{task.title}</li>)}</ol></div>;
    })}
  </section>;
}
