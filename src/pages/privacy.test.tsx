import { HelmetProvider } from '@dr.pogodin/react-helmet';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PrivacyPage from './privacy';

function notice() {
  render(<HelmetProvider><PrivacyPage /></HelmetProvider>);
  return screen.getByRole('article');
}

describe('public privacy notice', () => {
  it('provides account, privacy and sensory controls and a contact without requiring sign-in', () => {
    const article = notice();
    expect(screen.getByRole('link', { name: 'My Account' })).toHaveAttribute('href', '/account');
    expect(screen.getByRole('link', { name: /messaging permissions/ })).toHaveAttribute('href', '/account/privacy');
    expect(screen.getByRole('link', { name: 'Sensory experience' })).toHaveAttribute('href', '/account/sensory');
    expect(screen.getByRole('link', { name: 'Offline guides' })).toHaveAttribute('href', '/grimoire?view=offline');
    expect(screen.getByRole('link', { name: 'request account deletion' })).toHaveAttribute('href', '/account/security?manage=deletion');
    expect(article).toHaveTextContent('30-day grace period');
    expect(article).toHaveTextContent('legal@spellful.com');
  });

  it('distinguishes local and server features, and optional website analytics', () => {
    const article = notice();
    expect(article).toHaveTextContent(/motion readings on your device/i);
    expect(article).toHaveTextContent(/without receiving your biometric data/i);
    expect(article).toHaveTextContent(/continue after sign-out/i);
    expect(article).toHaveTextContent(/Apple push token with your signed-in session/i);
    expect(article).toHaveTextContent(/offline use.+identifiers locally/i);
    expect(article).toHaveTextContent(/week and ritual count with its widget/i);
    expect(article).toHaveTextContent(/Apple processes App Store payments/i);
    expect(article).toHaveTextContent(/only after you opt in/i);
    expect(article).not.toHaveTextContent(/AdSense|LinkedIn|Meta's|Microsoft|co-sponsors|job applications/i);
  });
});
