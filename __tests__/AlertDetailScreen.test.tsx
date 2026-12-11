import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import AlertDetailScreen from '../src/screens/AlertDetailScreen';

jest.mock('../src/api', () => ({
  getEvent: jest.fn(),
  markFalseAlarm: jest.fn(),
  undoFalseAlarm: jest.fn(),
  USE_MOCK: false,
}));

const { getEvent, markFalseAlarm, undoFalseAlarm } = require('../src/api');

const mockNavigation = { goBack: jest.fn() };

function makeEvent(overrides = {}) {
  return {
    id: 'event-uuid-1',
    type: 'crowding',
    camera_name: 'Cash Counter',
    branch_name: 'Main Branch',
    occurred_at: '2026-12-11T10:00:00Z',
    confidence: 0.8,
    status: 'new',
    duration_s: 15,
    clip_url: null,
    thumb_url: null,
    ...overrides,
  };
}

describe('AlertDetailScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders event details after load', async () => {
    getEvent.mockResolvedValue(makeEvent());
    const component = render(
      <AlertDetailScreen
        navigation={mockNavigation as any}
        route={{ params: { eventId: 'event-uuid-1' } } as any}
      />,
    );
    await act(async () => {});
    expect(getEvent).toHaveBeenCalledWith('event-uuid-1');
    expect(component.getByText('Crowding')).toBeTruthy();
    expect(component.getByText(new Date('2026-12-11T10:00:00Z').toLocaleString())).toBeTruthy();
    expect(component.getByText('Cash Counter')).toBeTruthy();
    expect(component.getByText('Mark as false alarm')).toBeTruthy();
  });

  it('marks event as false alarm', async () => {
    getEvent.mockResolvedValue(makeEvent({ status: 'new' }));
    markFalseAlarm.mockResolvedValue(makeEvent({ status: 'false_alarm' }));
    const component = render(
      <AlertDetailScreen
        navigation={mockNavigation as any}
        route={{ params: { eventId: 'event-uuid-1' } } as any}
      />,
    );
    await act(async () => {});
    await act(async () => { fireEvent.press(component.getByText('Mark as false alarm')); });
    expect(markFalseAlarm).toHaveBeenCalledWith('event-uuid-1');
    expect(component.getByText('Undo false alarm')).toBeTruthy();
    expect(component.getByText('Marked as false alarm')).toBeTruthy();
  });

  it('undoes false alarm', async () => {
    getEvent.mockResolvedValue(makeEvent({ status: 'false_alarm' }));
    undoFalseAlarm.mockResolvedValue(makeEvent({ status: 'new' }));
    const component = render(
      <AlertDetailScreen
        navigation={mockNavigation as any}
        route={{ params: { eventId: 'event-uuid-1' } } as any}
      />,
    );
    await act(async () => {});
    await act(async () => { fireEvent.press(component.getByText('Undo false alarm')); });
    expect(undoFalseAlarm).toHaveBeenCalledWith('event-uuid-1');
    expect(component.getByText('Mark as false alarm')).toBeTruthy();
    expect(component.queryByText('Marked as false alarm')).toBeNull();
  });

  it('shows "Clip unavailable" when clip_url is null', async () => {
    getEvent.mockResolvedValue(makeEvent({ clip_url: null }));
    const component = render(
      <AlertDetailScreen
        navigation={mockNavigation as any}
        route={{ params: { eventId: 'event-uuid-1' } } as any}
      />,
    );
    await act(async () => {});
    expect(component.getByText('Clip unavailable')).toBeTruthy();
  });

  it('goes back on navigation goBack press', async () => {
    getEvent.mockResolvedValue(makeEvent());
    const component = render(
      <AlertDetailScreen
        navigation={mockNavigation as any}
        route={{ params: { eventId: 'event-uuid-1' } } as any}
      />,
    );
    await act(async () => {});
    fireEvent.press(component.getByText('Alerts'));
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });
});
