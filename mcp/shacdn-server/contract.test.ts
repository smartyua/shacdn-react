import { describe, expect, it } from 'vitest';
import {
  buildCompositionPlan,
  extractExportedTypes,
  formatComponentContracts,
  getComponentContract,
} from './src/lib/contract.js';

describe('MCP component contract & composition endpoints', () => {
  it('extracts live TypeScript props, slots, state control, and providers', () => {
    const dialog = getComponentContract('Dialog');
    expect(dialog).not.toBeNull();
    expect(dialog?.typeDefinitions.some((def) => def.includes('interface DialogProps'))).toBe(true);
    expect(dialog?.typeDefinitions.some((def) => def.includes('instant?: boolean'))).toBe(true);
    expect(dialog?.stateControl).toContain('open / defaultOpen / onOpenChange');
    expect(dialog?.slots).toContain('dialog-root');
    expect(dialog?.dependencyTree).toContain('Modal');

    const item = getComponentContract('Item');
    expect(item?.exports).toEqual([
      'Item',
      'ItemMedia',
      'ItemContent',
      'ItemTitle',
      'ItemDescription',
    ]);
    expect(item?.typeDefinitions.join('\n')).toContain("'default' | 'outline' | 'muted'");

    const toast = getComponentContract('Toast');
    expect(toast?.exports).toContain('useToastActions');
    expect(toast?.providers.some((p) => p.includes('ToastProvider'))).toBe(true);
  });

  it('detects asChild triggers and resolves alias contracts', () => {
    const tooltip = getComponentContract('Tooltip');
    expect(tooltip?.asChildTriggers).toContain('TooltipTrigger');
    expect(tooltip?.providers.some((p) => p.includes('TooltipProvider'))).toBe(true);

    const dropdown = getComponentContract('DropdownMenu');
    expect(dropdown?.asChildTriggers).toContain('DropdownMenuTrigger');

    const sheet = getComponentContract('Sheet');
    expect(sheet?.aliasOf).toBe('Drawer');
    expect(sheet?.exports).toContain('SheetFooter');

    const locale = getComponentContract('Locale');
    expect(locale?.demoOnly).toBe(true);
    expect(locale?.interactionNotes.some((n) => n.includes('DEMO-ONLY'))).toBe(true);
  });

  it('formats multi-component contracts compactly and reports unknown names', () => {
    const output = formatComponentContracts(['Button', 'Select', 'NonExistentWidget']);
    expect(output).toContain('## Combined Install & Dependency Graph');
    expect(output).toContain('Unknown components: NonExistentWidget');
    expect(output).toContain('## Button');
    expect(output).toContain('## Select');
    expect(output).toContain('Floating');
  });

  it('parses brace-balanced exported interfaces and type aliases', () => {
    const defs = extractExportedTypes(`
      export interface SampleProps {
        variant?: 'default' | 'muted';
        meta?: { id: string; count: number };
      }
      export type SampleSize = 'sm' | 'md';
      const internalHelper = () => null;
    `);
    expect(defs).toHaveLength(2);
    expect(defs[0]).toContain('interface SampleProps');
    expect(defs[1]).toBe("export type SampleSize = 'sm' | 'md';");
  });

  it('plans multi-object compositions and flags pairwise interaction anti-patterns', () => {
    const modalPlan = buildCompositionPlan({
      components: ['Dialog', 'AlertDialog', 'Form', 'Input', 'Select', 'DropdownMenu', 'Button', 'Toast'],
    });
    expect(modalPlan).toContain('Stacked Modals');
    expect(modalPlan).toContain('Trigger wiring (`asChild`)');
    expect(modalPlan).toContain('Floating inside Modal/Drawer');
    expect(modalPlan).toContain('useToastActions()');

    const cardPlan = buildCompositionPlan({
      components: ['Card', 'Accordion', 'Table', 'SiteHeader'],
    });
    expect(cardPlan).toContain('No Box-in-Box');
    expect(cardPlan).toContain('Demo-only exclusion');
    expect(cardPlan).not.toContain('--components Card,Accordion,Table,SiteHeader');
  });

  it('returns ready-to-use TSX blueprints for built-in scenarios', () => {
    const settingsPlan = buildCompositionPlan({ scenario: 'settings-page' });
    expect(settingsPlan).toContain('WorkspaceSettings');
    expect(settingsPlan).toContain('useToastActions');
    expect(settingsPlan).toContain('HoldToConfirm');

    const chatPlan = buildCompositionPlan({ scenario: 'ai-chat' });
    expect(chatPlan).toContain('MessageScrollerProvider');
    expect(chatPlan).toContain('ToolCallGroup');
  });
});
