import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, DataTable, EmptyState, IconButton, ListPageTemplate, Menu, toast, useConfirm, type DataTableColumn, type MenuItem, type PageAction } from '@so360/design-system';
import { MoreVertical, Plus, Workflow } from 'lucide-react';
import { useShellBridge } from '@so360/shell-context';
import { flowApi } from '../services/flowApi';
import type { FlowDefinition } from '../types/flow';

export const FlowDashboard = () => {
    const navigate = useNavigate();
    const shell = useShellBridge();
    const canAccessAutomation = (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('submodule:flow:automation_rules') ?? false);
    const canCreateFlow = (shell?.permissionsLoaded === true) && (shell?.hasPermission?.('workflows.create') ?? false) && (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('action:flow:definitions:create') ?? true);
    const canManageFlow = (shell?.permissionsLoaded === true) && (shell?.hasPermission?.('workflows.update') ?? false) && (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('submodule:flow:builder') ?? true);
    const [confirm, confirmDialog] = useConfirm();
    const canStartInstance = (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('action:flow:instances:start') ?? true);
    const canAccessBuilder = (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('submodule:flow:builder') ?? true);
    const canAccessPolicies = (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('submodule:flow:approval_policies') ?? true);
    const [flows, setFlows] = useState<FlowDefinition[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedModule, setSelectedModule] = useState<string>('');

    const modules = [
        { code: 'module:crm:lead', name: 'CRM - Leads' },
        { code: 'module:crm:deal', name: 'CRM - Deals' },
        { code: 'module:projects:task', name: 'Projects - Tasks' },
        { code: 'module:projects:project', name: 'Projects - Projects' },
        { code: 'module:projects:stages', name: 'Projects - Stages' },
        { code: 'module:procurement:pr', name: 'Procurement - PRs' },
        { code: 'module:procurement:po', name: 'Procurement - POs' },
        { code: 'module:timesheet:batch', name: 'Timesheet - Batches' },
        { code: 'module:accounting:expense', name: 'Accounting - Expenses' },
        { code: 'module:accounting:invoice', name: 'Accounting - Invoices' },
        { code: 'module:dailystore:order', name: 'Daily Store - Orders' },
        { code: 'module:fulfillment:order', name: 'Fulfillment - Orders' },
        { code: 'module:inbox:conversation', name: 'Inbox - Conversations' },
        { code: 'module:inventory:item', name: 'Inventory - Items' },
        { code: 'module:people:leave', name: 'People Connect - Leave Requests' },
        { code: 'module:support:ticket', name: 'Support - Tickets' },
    ];

    useEffect(() => {
        loadFlows();
    }, [selectedModule]);

    const loadFlows = async () => {
        try {
            setLoading(true);
            const response = await flowApi.getFlowDefinitions(selectedModule || undefined, { includeInactive: true });
            setFlows(response.data);
        } catch (error) {
            console.error('Failed to load flows:', error);
        } finally {
            setLoading(false);
        }
    };

    const toggleActive = async (flow: FlowDefinition) => {
        const next = !flow.is_active;
        setFlows((prev) => prev.map((f) => (f.id === flow.id ? { ...f, is_active: next } : f)));
        try {
            await flowApi.setFlowActive(flow.id, next);
            toast.success(next ? `"${flow.name}" enabled` : `"${flow.name}" disabled`);
        } catch (error) {
            setFlows((prev) => prev.map((f) => (f.id === flow.id ? { ...f, is_active: flow.is_active } : f)));
            // Error toast comes from the flowApi interceptor.
            console.error('Failed to toggle flow:', error);
        }
    };

    const deleteFlow = async (flow: FlowDefinition) => {
        const ok = await confirm({
            title: 'Delete flow?',
            message: `"${flow.name}" will be deleted. This is blocked while it has live instances.`,
            confirmLabel: 'Delete',
            intent: 'danger',
        });
        if (!ok) return;
        try {
            await flowApi.deleteFlowDefinition(flow.id);
            setFlows((prev) => prev.filter((f) => f.id !== flow.id));
            toast.success(`"${flow.name}" deleted`);
        } catch (error) {
            // 409 (live instances) message is toasted by the flowApi interceptor; the row stays.
            console.error('Failed to delete flow:', error);
        }
    };

    const rowMenu = (flow: FlowDefinition): MenuItem[] => [
        { label: 'Edit', onSelect: () => navigate(`/flow/builder/${flow.id}`) },
        { label: flow.is_active ? 'Disable' : 'Enable', onSelect: () => { void toggleActive(flow); } },
        { label: 'Delete', danger: true, onSelect: () => { void deleteFlow(flow); } },
    ];

    const columns: DataTableColumn<FlowDefinition>[] = [
        {
            key: 'name',
            header: 'Flow',
            render: (flow) => (
                <div className="min-w-0">
                    <div className="font-medium text-fg truncate">{flow.name}</div>
                    {flow.description && <div className="text-xs text-fg-muted truncate">{flow.description}</div>}
                </div>
            ),
        },
        { key: 'module_code', header: 'Module', hideBelow: 'medium', render: (flow) => <span className="text-fg-subtle">{flow.module_code}</span> },
        { key: 'states', header: 'States', align: 'right', render: (flow) => `${flow.states?.length || 0} states` },
        { key: 'transitions', header: 'Transitions', align: 'right', render: (flow) => `${flow.transitions?.length || 0} transitions` },
        {
            key: 'status',
            header: 'Status',
            render: (flow) => <Badge tone={flow.is_active ? 'success' : 'neutral'} size="sm">{flow.is_active ? 'Active' : 'Inactive'}</Badge>,
        },
        ...(canManageFlow ? [{
            key: 'actions',
            header: '',
            align: 'right' as const,
            render: (flow: FlowDefinition) => (
                <span onClick={(e) => e.stopPropagation()}>
                    <Menu
                        name={`flow-row-${flow.id}`}
                        trigger={<IconButton label={`Actions for ${flow.name}`} icon={<MoreVertical className="w-4 h-4" />} />}
                        items={rowMenu(flow)}
                    />
                </span>
            ),
        }] : []),
    ];

    const moreActions: PageAction[] = [
        { id: 'simulator', label: 'Simulator', onSelect: () => navigate('/flow/simulator') },
        { id: 'approval-dashboard', label: 'Approval dashboard', onSelect: () => navigate('/flow/approvals/dashboard') },
        { id: 'pending-approvals', label: 'Pending approvals', onSelect: () => navigate('/flow/approvals/pending') },
        ...(canAccessPolicies ? [{ id: 'approval-policies', label: 'Approval policies', onSelect: () => navigate('/flow/approvals/policies') }] : []),
        ...(canAccessAutomation ? [{ id: 'automations', label: 'Automations', onSelect: () => navigate('/flow/automation') }] : []),
        { id: 'view-instances', label: 'View instances', onSelect: () => navigate('/flow/instances') },
    ];

    return (
        <ListPageTemplate trail={[]}
            title="Flow Definitions"
            description="Manage workflow definitions across all modules"
            count={loading ? undefined : flows.length}
            primaryAction={
                canCreateFlow ? {
                    id: 'new-flow',
                    label: 'New flow',
                    icon: <Plus />,
                    onSelect: () => navigate('/flow/builder/new'),
                } : undefined
            }
            moreActions={moreActions}
            filters={{
                fields: [
                    {
                        key: 'module',
                        label: 'Module',
                        type: 'select',
                        options: modules.map((mod) => ({ value: mod.code, label: mod.name })),
                    },
                ],
                values: { module: selectedModule },
                onChange: (values) => setSelectedModule((values.module as string) || ''),
                onClear: () => setSelectedModule(''),
            }}
            loading={loading} loadingColumns={6}
        >
            <DataTable
                columns={columns}
                rows={flows}
                rowKey={(flow) => flow.id}
                loading={loading}
                onRowClick={(flow) => navigate(`/flow/builder/${flow.id}`)}
                emptyState={
                    <EmptyState
                        icon={Workflow}
                        title={selectedModule ? 'No flows found for this module' : 'No flows created yet'}
                        description="Create your first workflow to get started"
                    />
                }
            />
            {confirmDialog}
        </ListPageTemplate>
    );
};
