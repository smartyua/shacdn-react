import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useStubbedLayout } from '../../test/layout';
import { Button } from '../Button/Button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './Tooltip';

describe('Tooltip', () => {
  useStubbedLayout();

  it('shows tooltip content on hover', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>
            <Button type="button">Hint</Button>
          </TooltipTrigger>
          <TooltipContent>More detail</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );

    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    await user.hover(screen.getByRole('button', { name: 'Hint' }));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('More detail');
  });

  it('marks subsequent tooltips as instant during warm handoff', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider skipDelayDuration={300}>
        <Tooltip>
          <TooltipTrigger>
            <Button type="button">First</Button>
          </TooltipTrigger>
          <TooltipContent>First tip</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger>
            <Button type="button">Second</Button>
          </TooltipTrigger>
          <TooltipContent>Second tip</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );

    await user.hover(screen.getByRole('button', { name: 'First' }));
    expect(document.querySelector('[role="tooltip"]')).not.toHaveAttribute('data-instant');

    await user.unhover(screen.getByRole('button', { name: 'First' }));
    await user.hover(screen.getByRole('button', { name: 'Second' }));
    expect(document.querySelector('[role="tooltip"]')).toHaveAttribute('data-instant', 'true');
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('Second tip');
  });
});
