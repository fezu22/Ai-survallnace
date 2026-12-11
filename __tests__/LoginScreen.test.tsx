import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import LoginScreen from '../src/screens/LoginScreen';

// Mock api module
jest.mock('../src/api', () => ({
  login: jest.fn(),
  getMe: jest.fn(),
  logout: jest.fn(),
  USE_MOCK: false,
}));

const { login, getMe, logout } = require('../src/api');

const MOCK_USER = { email: 'owner@demo.com', name: 'Demo Owner', role: 'owner', branches: [] };

describe('LoginScreen', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it('renders email and password fields', () => {
    const { getByPlaceholderText, getByText } = render(<LoginScreen onLogin={jest.fn()} />);
    expect(getByPlaceholderText('you@example.com')).toBeTruthy();
    expect(getByPlaceholderText('••••••••')).toBeTruthy();
    expect(getByText('Sign in')).toBeTruthy();
  });

  it('calls login and onLogin on success', async () => {
    login.mockResolvedValue({ access: 'tok', refresh: 'ref' });
    getMe.mockResolvedValue(MOCK_USER);
    const onLogin = jest.fn();
    const { getByPlaceholderText, getByText } = render(<LoginScreen onLogin={onLogin} />);

    fireEvent.changeText(getByPlaceholderText('you@example.com'), 'owner@demo.com');
    fireEvent.changeText(getByPlaceholderText('••••••••'), 'Demo1234!');
    await act(async () => { fireEvent.press(getByText('Sign in')); });

    expect(login).toHaveBeenCalledWith('owner@demo.com', 'Demo1234!');
    expect(onLogin).toHaveBeenCalledWith(MOCK_USER);
  });

  it('shows alert on wrong credentials', async () => {
    login.mockRejectedValue(new Error('Invalid credentials'));
    const { Alert } = require('react-native');
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { getByPlaceholderText, getByText } = render(<LoginScreen onLogin={jest.fn()} />);

    fireEvent.changeText(getByPlaceholderText('you@example.com'), 'bad@bad.com');
    fireEvent.changeText(getByPlaceholderText('••••••••'), 'wrongpass');
    await act(async () => { fireEvent.press(getByText('Sign in')); });

    expect(Alert.alert).toHaveBeenCalledWith('Login failed', 'Invalid credentials');
    expect(getMe).not.toHaveBeenCalled();
  });

  it('requires both fields — shows alert when empty', async () => {
    const { Alert } = require('react-native');
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { getByText } = render(<LoginScreen onLogin={jest.fn()} />);

    await act(async () => { fireEvent.press(getByText('Sign in')); });

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Enter email and password.');
    expect(login).not.toHaveBeenCalled();
  });
});
