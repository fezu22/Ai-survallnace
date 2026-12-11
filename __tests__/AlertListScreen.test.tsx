import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import AlertListScreen from '../src/screens/AlertListScreen';

jest.mock('../src/api', () => ({ getEvents: jest.fn(), USE_MOCK: false }));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => () => void) => { require('react').useEffect(cb, [cb]); },
}));

const { getEvents } = require('../src/api');

const MOCK_USER = { email: 'owner@demo.com', name: 'Demo Owner', role: 'owner', branches: [] };

function makeEvent(overrides = {}) {
  return {
    id: 'e1',
    type: 'after_hours_motion',
    camera_name: 'Main Gate',
    branch_name: 'Main Branch',
    occurred_at: new Date().toISOString(),
    confidence: 0.9,
    status: 'new',
    ...overrides,
  };
}

const mockNavigation = { navigate: jest.fn() };

describe('AlertListScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows events after load', async () => {
    getEvents.mockResolvedValue({
      count: 1, next: null, previous: null,
      results: [makeEvent({ id: 'e1', type: 'after_hours_motion' })],
    });
    const component = render(
      <AlertListScreen navigation={mockNavigation as any} user={MOCK_USER} onLogout={jest.fn()} />,
    );
    await act(async () => {});
    expect(getEvents).toHaveBeenCalledWith(1);
    expect(component.getByText('After-hours motion')).toBeTruthy();
    expect(component.getByText('Main Gate')).toBeTruthy();
  });

  it('shows "No alerts" when list is empty', async () => {
    getEvents.mockResolvedValue({ count: 0, next: null, previous: null, results: [] });
    const component = render(
      <AlertListScreen navigation={mockNavigation as any} user={MOCK_USER} onLogout={jest.fn()} />,
    );
    await act(async () => {});
    expect(component.getByText('No alerts')).toBeTruthy();
  });

  it('shows false alarm badge when status is false_alarm', async () => {
    getEvents.mockResolvedValue({
      count: 1, next: null, previous: null,
      results: [makeEvent({ status: 'false_alarm' })],
    });
    const component = render(
      <AlertListScreen navigation={mockNavigation as any} user={MOCK_USER} onLogout={jest.fn()} />,
    );
    await act(async () => {});
    expect(component.getByText('False alarm')).toBeTruthy();
  });

  it('shows active count header when there are new events', async () => {
    getEvents.mockResolvedValue({
      count: 3, next: null, previous: null,
      results: [makeEvent({ id: 'e1', status: 'new' }), makeEvent({ id: 'e2', status: 'new' }), makeEvent({ id: 'e3', status: 'false_alarm' })],
    });
    const component = render(
      <AlertListScreen navigation={mockNavigation as any} user={MOCK_USER} onLogout={jest.fn()} />,
    );
    await act(async () => {});
    expect(component.getByText('2 active')).toBeTruthy();
  });

  it('navigates to detail screen on event press', async () => {
    getEvents.mockResolvedValue({
      count: 1, next: null, previous: null,
      results: [makeEvent({ id: 'event-uuid-123' })],
    });
    const component = render(
      <AlertListScreen navigation={mockNavigation as any} user={MOCK_USER} onLogout={jest.fn()} />,
    );
    await act(async () => {});
    fireEvent.press(component.getByText('After-hours motion'));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('AlertDetail', { eventId: 'event-uuid-123' });
  });
});
