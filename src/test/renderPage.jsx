import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { withConfirm } from './confirm';

/** Render a page with the given RTK Query APIs, a router and the confirm dialog. */
export const renderPage = (ui, apis, { route = '/' } = {}) => {
  const store = configureStore({
    reducer: {
      auth: (state = { user: { full_name: 'Test Admin', email: 'admin@example.com' } }) => state,
      ...Object.fromEntries(apis.map((api) => [api.reducerPath, api.reducer])),
    },
    middleware: (getDefault) => getDefault().concat(...apis.map((api) => api.middleware)),
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>{withConfirm(ui)}</MemoryRouter>
    </Provider>
  );
};
