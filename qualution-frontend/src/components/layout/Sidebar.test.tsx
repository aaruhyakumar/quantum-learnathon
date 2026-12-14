import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Sidebar } from './Sidebar';

describe('Sidebar Component — Operations Palette', () => {
  it('renders Operations title without wire controls (kept on canvas toolbar)', () => {
    const onInsertGate = vi.fn();

    render(
      <Sidebar
        onAddWire={vi.fn()}
        onRemoveWire={vi.fn()}
        onClearCircuit={vi.fn()}
        onInsertGate={onInsertGate}
      />
    );

    // Operations title
    expect(screen.getByText('Operations')).toBeInTheDocument();

    // Wire controls are intentionally excluded from Sidebar Operations panel
    expect(screen.queryByTestId('btn-add-wire')).not.toBeInTheDocument();
    expect(screen.queryByTestId('btn-remove-wire')).not.toBeInTheDocument();
    expect(screen.queryByTestId('btn-clear-circuit')).not.toBeInTheDocument();
  });

  it('renders standard IBM operations like H, X (⊕), CX, T, Z, RX, RY, S and triggers double-click insertion', () => {
    const onInsertGate = vi.fn();

    render(<Sidebar onInsertGate={onInsertGate} />);

    // Check presence of tiles
    const hGate = screen.getByTestId('palette-gate-h');
    const xGate = screen.getByTestId('palette-gate-x');
    const cxGate = screen.getByTestId('palette-gate-cx');

    expect(hGate).toBeInTheDocument();
    expect(xGate).toBeInTheDocument();
    expect(cxGate).toBeInTheDocument();

    // Double-click to insert
    act(() => {
      fireEvent.doubleClick(hGate);
    });

    expect(onInsertGate).toHaveBeenCalledWith('h');
  });

  it('filters operations when searching', () => {
    render(<Sidebar />);

    // Open search
    const searchBtn = screen.getByLabelText('Search Operations');
    fireEvent.click(searchBtn);

    const searchInput = screen.getByTestId('gate-search-input');
    fireEvent.change(searchInput, { target: { value: 'hadamard' } });

    expect(screen.getByTestId('palette-gate-h')).toBeInTheDocument();
    expect(screen.queryByTestId('palette-gate-cx')).not.toBeInTheDocument();
  });
});
