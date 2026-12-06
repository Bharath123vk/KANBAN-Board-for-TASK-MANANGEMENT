import { liveReducer } from '../features/tasks/live';
import { configureStore, createAsyncThunk, createSlice, createListenerMiddleware } from '@reduxjs/toolkit';
import { access, authReducer, signedIn, signedOut } from '../features/access/state';
import axios from 'axios';

export const checkHealth = createAsyncThunk('health/check', async () => {
  const response = await axios.get('/api/health', { timeout: 5000 });
  if (response.data.status !== 'ok') throw new Error('Service unavailable');
});
const health = createSlice({
  name: 'health',
  initialState: { status: 'checking' },
  reducers: {},
  extraReducers: builder => builder
    .addCase(checkHealth.pending, state => { state.status = 'checking'; })
    .addCase(checkHealth.fulfilled, state => { state.status = 'online'; })
    .addCase(checkHealth.rejected, state => { state.status = 'unavailable'; })
});
const listener = createListenerMiddleware();
listener.startListening({ actionCreator: signedIn, effect: action => { sessionStorage.setItem('kanban.token', action.payload); } });
listener.startListening({ actionCreator: signedOut, effect: (_action, api) => {
  sessionStorage.removeItem('kanban.token');
  api.dispatch(access.util.resetApiState());
} });
export const store = configureStore({
  reducer: { liveTasks: liveReducer, health: health.reducer, auth: authReducer, [access.reducerPath]: access.reducer },
  middleware: defaults => defaults().prepend(listener.middleware).concat(access.middleware)
});
