import { configureStore, createAsyncThunk, createSlice } from '@reduxjs/toolkit';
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
export const store = configureStore({ reducer: { health: health.reducer } });
