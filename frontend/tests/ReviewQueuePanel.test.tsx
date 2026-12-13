import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReviewQueuePanel } from '../src/components/ReviewQueuePanel';
import { Incident } from '../src/types';

describe('ReviewQueuePanel component', () => {
  it('renders low-confidence and false-alarm incidents visibly and never auto-dismisses them', async () => {
    const user = userEvent.setup();
    const onPromote = vi.fn();
    const onReject = vi.fn();
    const onSelect = vi.fn();

    const reviewIncidents: Incident[] = [
      {
        id: 'INC-002',
        locationNode: 'N18',
        locationLabel: 'North Industrial N18',
        type: 'alarm',
        severity: 'low',
        confidence: 0.35,
        confidenceLabel: 'simulated',
        sources: [],
        status: 'under_review',
        falseAlarmFlagged: true,
        reviewReason: 'Flagged as potential false alarm (retained for human verification)',
        recommendedUnitId: null,
        dispatchedUnitId: null,
        routeStatus: 'Held in review queue',
        approvalStatus: 'under_review',
        createdAt: '2026-01-01T00:00:10Z',
        updatedAt: '2026-01-01T00:00:10Z',
        simulatedCreatedAtSec: 10,
        simulatedUpdatedAtSec: 10,
      },
    ];

    render(
      <ReviewQueuePanel
        incidents={reviewIncidents}
        busy={false}
        onSelectIncident={onSelect}
        onPromote={onPromote}
        onReject={onReject}
      />,
    );

    expect(screen.getByText(/Never Auto-Dismissed/i)).toBeInTheDocument();
    expect(screen.getByText(/INC-002/i)).toBeInTheDocument();
    expect(screen.getByText(/False Alarm Flagged/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Evaluate for Approval/i }));
    expect(onPromote).toHaveBeenCalledWith('INC-002');

    await user.click(screen.getByRole('button', { name: /Reject/i }));
    expect(onReject).toHaveBeenCalledWith(
      'INC-002',
      'Human dispatcher confirmed false alarm in review queue',
    );
  });
});
