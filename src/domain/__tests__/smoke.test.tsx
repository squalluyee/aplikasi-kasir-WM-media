import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../../App';

describe('scaffold smoke check', () => {
  it('renders application shell', () => {
    render(<App />);
    expect(screen.getByText('KasirKu')).toBeInTheDocument();
  });
});
