import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { UserRole } from '@routesphere/shared';
import { Providers } from '@/components/providers';
import { RoleGuard } from '@/components/role-guard';
import { AiAssistantDrawer } from '@/components/ai-assistant-drawer';
import DispatchPage from '@/app/dispatch/page';
import TrackPage from '@/app/track/page';
import LoginPage from '@/app/login/page';
import DriverPage from '@/app/driver/page';
import CustomerDashboardPage from '@/app/customer/page';

function renderWithProviders(ui: React.ReactElement) {
  return render(<Providers>{ui}</Providers>);
}

describe('RouteSphere Frontend — Assessment 01', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('renders the main dispatcher dashboard and customer tracking path', async () => {
    window.localStorage.setItem(
      'routesphere_auth_session',
      JSON.stringify({
        id: 'USR-001',
        name: 'Alex Morgan',
        email: 'dispatcher@routesphere.local',
        role: UserRole.DISPATCHER,
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<DispatchPage />);

    expect(screen.getByRole('heading', { name: /Dispatcher Console/i })).toBeInTheDocument();
    expect(screen.getAllByText('SHP-1042').length).toBeGreaterThan(0);
    expect(screen.getByText('SHP-1045')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search shipments/i);
    await user.type(searchInput, 'Northstar');
    expect(screen.getAllByText('SHP-1042').length).toBeGreaterThan(0);
    expect(screen.queryByText('SHP-1045')).not.toBeInTheDocument();

    renderWithProviders(<TrackPage />);
    expect(screen.getByRole('heading', { name: /Customer Shipment Tracking/i })).toBeInTheDocument();
    expect(screen.getByText(/SF General Depot, San Francisco, CA/i)).toBeInTheDocument();
  });

  it('validates invalid form inputs on login, tracking lookup, and POD forms', async () => {
    const user = userEvent.setup();

    // 1. Login form validation
    renderWithProviders(<LoginPage />);
    await user.type(screen.getByLabelText(/Email Address/i), 'not-an-email');
    await user.type(screen.getByLabelText(/Password/i), '123');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(screen.getByText(/Enter a valid work or customer email address/i)).toBeInTheDocument();
    expect(screen.getByText(/Password must be at least 8 characters/i)).toBeInTheDocument();

    // 2. Tracking ID validation
    renderWithProviders(<TrackPage />);
    const trackingInput = screen.getByLabelText(/Tracking ID/i);
    await user.clear(trackingInput);
    await user.type(trackingInput, 'a!');
    await user.click(screen.getByRole('button', { name: /Track Shipment/i }));
    expect(screen.getByText(/Tracking ID must be at least 4 characters/i)).toBeInTheDocument();

    // 3. Driver POD validation
    window.localStorage.setItem(
      'routesphere_auth_session',
      JSON.stringify({
        name: 'Elena Vance',
        email: 'elena@routesphere.local',
        role: UserRole.DRIVER,
      })
    );
    renderWithProviders(<DriverPage />);
    await user.click(screen.getByRole('button', { name: /Submit Proof of Delivery/i }));
    expect(screen.getByText(/Recipient name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Signature or confirmation code must be at least 3 characters/i)).toBeInTheDocument();
  });

  it('enforces role view boundaries via RoleGuard', () => {
    window.localStorage.setItem(
      'routesphere_auth_session',
      JSON.stringify({
        name: 'Customer User',
        email: 'customer@routesphere.local',
        role: UserRole.CUSTOMER,
      })
    );

    renderWithProviders(
      <RoleGuard pathname="/dispatch" requiredRoles={[UserRole.DISPATCHER, UserRole.FLEET_ADMIN]}>
        <div>Protected Dispatch Content</div>
      </RoleGuard>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/Access Restricted for Customer/i);
    expect(screen.queryByText('Protected Dispatch Content')).not.toBeInTheDocument();
  });

  it('falls back to deterministic mock fixtures when AI provider is unavailable', async () => {
    vi.stubEnv('NEXT_PUBLIC_AI_ENABLED', 'true');
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network offline'));

    const user = userEvent.setup();
    render(
      <AiAssistantDrawer
        isOpen={true}
        onClose={vi.fn()}
        userRole={UserRole.DISPATCHER}
      />
    );

    const input = screen.getByLabelText(/Ask RouteSphere Assistant/i);
    await user.type(input, 'Why is SHP-1045 delayed?');
    await user.click(screen.getByRole('button', { name: /Send message/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/Offline Summary/i)).toBeInTheDocument();
        expect(screen.getByText(/SHP-1045 \/ TRK-90425/i)).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    const upButton = screen.getByRole('button', { name: /^Helpful response$/i });
    await user.click(upButton);
    expect(upButton).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders rich customer dashboard with route map, partner card, and masked contact', async () => {
    window.localStorage.setItem(
      'routesphere_auth_session',
      JSON.stringify({
        id: 'USR-004',
        name: 'Jordan Lee',
        email: 'customer@routesphere.local',
        role: UserRole.CUSTOMER,
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<CustomerDashboardPage />);

    expect(screen.getByRole('heading', { name: /My Deliveries/i })).toBeInTheDocument();
    expect(screen.getByText(/Active Deliveries/i)).toBeInTheDocument();
    expect(screen.getByText(/Elena Vance/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Contact Partner/i }));
    expect(screen.getByRole('dialog', { name: /Masked Contact Info/i })).toHaveTextContent(
      '+1 (555) ***-0142'
    );
  });
});
