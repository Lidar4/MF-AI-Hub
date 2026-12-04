import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

const navButton = (name: string) => screen.getByRole('button', { name });

/* Preferences persist in localStorage, so each test starts from a clean device. */
beforeEach(() => window.localStorage.clear());

describe('navigation', () => {
  it('marks the active page with aria-current', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(navButton('Overview')).toHaveAttribute('aria-current', 'page');

    await user.click(navButton('Tasks'));

    expect(navButton('Tasks')).toHaveAttribute('aria-current', 'page');
    expect(navButton('Overview')).not.toHaveAttribute('aria-current');
  });

  it('gives every icon-only control an accessible name', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: 'Help' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Search workspace' })).toBeInTheDocument();
  });
});

describe('task board', () => {
  it('adds tasks without duplicate keys and keeps each one addressable', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Tasks'));
    const addTask = screen.getByRole('button', { name: 'Add task' });

    await user.click(addTask);
    await user.click(addTask);

    const titles = screen.getAllByText(/^New demo task/).map(node => node.textContent);
    expect(titles).toEqual(['New demo task 5', 'New demo task 4']);
  });

  it('toggles a task to completed and updates the overview counter', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Tasks'));
    await user.click(screen.getByRole('button', { name: /Mark “Connect a GitHub repository” as completed/ }));

    const row = screen.getByText('Connect a GitHub repository').closest('.task-row') as HTMLElement;
    expect(within(row).getByText('Completed')).toBeInTheDocument();

    await user.click(navButton('Overview'));
    const stat = screen.getByText('Tasks in board').closest('.stat-card') as HTMLElement;
    expect(within(stat).getByText('2 completed')).toBeInTheDocument();
  });
});

describe('search', () => {
  it('filters the page it is on and clears with Escape', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Agents'));
    const search = screen.getByRole('textbox', { name: 'Search workspace' });

    await user.type(search, 'research');

    expect(screen.getByRole('heading', { name: 'Research Assistant' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Project Planner' })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(search).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Project Planner' })).toBeInTheDocument();
  });

  it('focuses search when "/" is pressed', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.keyboard('/');

    expect(screen.getByRole('textbox', { name: 'Search workspace' })).toHaveFocus();
  });
});

describe('chat', () => {
  it('sends a message and renders it in a live log', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Chat'));
    const compose = screen.getByRole('textbox', { name: 'Message MF Assistant' });

    await user.type(compose, 'Hello there{Enter}');

    const log = screen.getByRole('log');
    expect(within(log).getByText('Hello there')).toBeInTheDocument();
    expect(within(log).getByText(/Demo response/)).toBeInTheDocument();
    expect(compose).toHaveValue('');
  });
});

describe('agents and plugins', () => {
  it('gives the enable switch an accessible name and keeps it keyboard reachable', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Agents'));
    const toggle = screen.getByRole('checkbox', { name: 'Enable Project Planner' });

    await user.click(toggle);

    expect(toggle).not.toBeChecked();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
  });

  it('reflects plugin installation in the overview stats', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Plugins'));
    await user.click(screen.getAllByRole('button', { name: 'Add plugin' })[0]);
    await user.click(navButton('Overview'));

    const stat = screen.getByText('Available plugins').closest('.stat-card') as HTMLElement;
    expect(within(stat).getByText('2 added')).toBeInTheDocument();
  });

  it('expands agent details instead of showing a dead affordance', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Agents'));
    const details = screen.getAllByRole('button', { name: /Details/ })[0];

    expect(details).toHaveAttribute('aria-expanded', 'false');
    await user.click(details);

    expect(details).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Demo profile/)).toBeInTheDocument();
  });
});

describe('settings', () => {
  it('switches theme on the app shell', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    await user.click(navButton('Settings'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'Light');

    expect(container.querySelector('.app-shell')).toHaveAttribute('data-theme', 'light');
  });

  it('confirms the saved language preference instead of silently ignoring it', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Settings'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Workspace language' }), 'বাংলা');

    expect(screen.getByRole('status')).toHaveTextContent('বাংলা');
    expect(window.localStorage.getItem('mf-language')).toBe('বাংলা');
  });

  it('keeps the language note on Settings rather than every page', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(navButton('Settings'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Workspace language' }), 'বাংলা');
    await user.click(navButton('Overview'));

    expect(screen.queryByText(/Language preference saved/)).not.toBeInTheDocument();
  });

  it('remembers the theme across a reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    await user.click(navButton('Settings'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'Light');
    first.unmount();

    const { container } = render(<App />);

    /* The shell is themed from stored state as soon as it mounts. */
    expect(container.querySelector('.app-shell')).toHaveAttribute('data-theme', 'light');

    await user.click(navButton('Settings'));
    expect(screen.getByRole('combobox', { name: 'Theme' })).toHaveValue('Light');
  });

  it('stays usable when storage is blocked', async () => {
    const user = userEvent.setup();
    const setItem = window.localStorage.setItem;
    const getItem = window.localStorage.getItem;
    window.localStorage.setItem = () => { throw new Error('quota exceeded'); };
    window.localStorage.getItem = () => { throw new Error('storage disabled'); };

    try {
      render(<App />);
      await user.click(navButton('Settings'));
      await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'Light');

      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    } finally {
      window.localStorage.setItem = setItem;
      window.localStorage.getItem = getItem;
    }
  });
});
