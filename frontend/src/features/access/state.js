import { createSlice } from '@reduxjs/toolkit';
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

const auth = createSlice({
  name: 'auth',
  initialState: { token: sessionStorage.getItem('kanban.token') },
  reducers: {
    signedIn: (state, action) => { state.token = action.payload; },
    signedOut: state => { state.token = null; }
  }
});
export const { signedIn, signedOut } = auth.actions;
export const authReducer = auth.reducer;
const query = fetchBaseQuery({ baseUrl: '/api', prepareHeaders(headers, { getState }) {
  const token = getState().auth.token;
  if (token) headers.set('authorization', 'Bearer ' + token);
  return headers;
} });

export const access = createApi({
  reducerPath: 'access',
  baseQuery: async (args, api, options) => {
    const token = api.getState().auth.token;
    const result = await query(args, api, options);
    if (result.error?.status === 401 && token && token === api.getState().auth.token) api.dispatch(signedOut());
    return result;
  },
  tagTypes: ['Workspace', 'Invitation', 'Analytics'],
  endpoints: build => ({
    session: build.mutation({ query: ({ mode, ...body }) => ({ url: '/auth/' + mode, method: 'POST', body }) }),
    workspaces: build.query({ query: () => '/workspaces', providesTags: ['Workspace'] }),
    analytics: build.query({
      query: id => '/workspaces/' + id + '/analytics',
      providesTags: (_data, _error, id) => [{ type: 'Analytics', id }]
    }),
    members: build.query({ query: id => '/workspaces/' + id + '/members', providesTags: ['Workspace'] }),
    invitations: build.query({ query: () => '/invitations', providesTags: ['Invitation'] }),
    create: build.mutation({ query: name => ({ url: '/workspaces', method: 'POST', body: { name } }), invalidatesTags: ['Workspace'] }),
    accept: build.mutation({ query: id => ({ url: '/invitations/' + id + '/accept', method: 'POST' }), invalidatesTags: ['Workspace','Invitation'] }),
    invite: build.mutation({ query: ({ id, email }) => ({ url: '/workspaces/' + id + '/invite', method: 'POST', body: { email } }), invalidatesTags: ['Invitation'] }),
    sent: build.query({ query: id => '/workspaces/' + id + '/invitations', providesTags: ['Invitation'] }),
    revoke: build.mutation({ query: ({ id, invitationId }) => ({ url: '/workspaces/' + id + '/invitations/' + invitationId, method: 'DELETE' }), invalidatesTags: ['Invitation'] }),
    editMember: build.mutation({ query: ({ id, userId, role }) => ({
      url: '/workspaces/' + id + '/members/' + userId, method: role ? 'PATCH' : 'DELETE', body: role ? { role } : undefined
    }), invalidatesTags: ['Workspace'] })
  })
});
