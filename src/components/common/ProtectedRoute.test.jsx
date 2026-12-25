import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

let auth = { user: null, authReady: true };
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('./AppLoader', () => ({ default: () => <div>loading</div> }));

import ProtectedRoute, { peekPendingDeltaReturn, savePendingDeltaReturn } from './ProtectedRoute';

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}{l.search}</div>;
}

const app = (start) => render(
  <MemoryRouter initialEntries={[start]}>
    <Routes>
      <Route path="/login" element={<Where />} />
      <Route path="/dashboard/*" element={<ProtectedRoute><Where /></ProtectedRoute>} />
    </Routes>
  </MemoryRouter>,
);

describe('ProtectedRoute: Delta return survives a sign-in', () => {
  beforeEach(() => { localStorage.clear(); auth = { user: null, authReady: true }; });

  it('signed out on a Delta return: saves the whole address and goes to login', () => {
    app('/dashboard/connect/delta/callback?code=abc&state=xyz');
    expect(screen.getByTestId('where').textContent).toBe('/login');
    expect(peekPendingDeltaReturn()).toBe('/dashboard/connect/delta/callback?code=abc&state=xyz');
  });

  it('after sign-in anywhere in the dashboard, resumes the Delta return once', () => {
    savePendingDeltaReturn({ pathname: '/dashboard/connect/delta/callback', search: '?code=abc&state=xyz' });
    auth = { user: { id: 'u1' }, authReady: true };
    app('/dashboard');
    expect(screen.getByTestId('where').textContent).toBe('/dashboard/connect/delta/callback?code=abc&state=xyz');
    expect(peekPendingDeltaReturn()).toBeNull();
  });

  it('a stale saved return is dropped', () => {
    savePendingDeltaReturn({ pathname: '/dashboard/connect/delta/callback', search: '?code=abc' }, Date.now() - 11 * 60_000);
    auth = { user: { id: 'u1' }, authReady: true };
    app('/dashboard');
    expect(screen.getByTestId('where').textContent).toBe('/dashboard');
    expect(localStorage.getItem('tgx_pending_delta_return')).toBeNull();
  });

  it('other pages are not saved', () => {
    app('/dashboard/rules?x=1');
    expect(peekPendingDeltaReturn()).toBeNull();
  });
});
