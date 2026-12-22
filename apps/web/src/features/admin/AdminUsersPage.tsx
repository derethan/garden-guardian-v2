import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Home, KeyRound, Pencil, Plus, Shield, Trash2, User, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  USER_ROLES,
  type AdminUserSummary,
  type HouseholdSummary,
  type UserRole,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime } from '../../lib/cn';
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormAlert,
  FormField,
  Input,
  Select,
} from '../../components/ui/primitives';

type AdminTab = 'users' | 'households';

export function AdminUsersPage() {
  const { repository, user: currentUser, mode, refreshSession } = useRepository();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab: AdminTab =
    searchParams.get('tab') === 'households' ? 'households' : 'users';
  const focusHouseholdId = searchParams.get('focus') || '';

  function setActiveTab(nextTab: AdminTab, focusId?: string) {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    if (focusId) next.set('focus', focusId);
    else next.delete('focus');
    setSearchParams(next, { replace: true });
  }

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['adminUsers', mode],
    queryFn: () => repository.adminListUsers(),
    enabled: currentUser?.role === 'admin',
  });

  const { data: households = [] } = useQuery({
    queryKey: ['adminHouseholds', mode],
    queryFn: () => repository.adminListHouseholds(),
    enabled: currentUser?.role === 'admin',
  });

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [newHouseholdId, setNewHouseholdId] = useState('');

  // Edit modal
  const [editing, setEditing] = useState<AdminUserSummary | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('user');
  const [editActive, setEditActive] = useState(true);
  const [editHouseholdId, setEditHouseholdId] = useState('');

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<AdminUserSummary | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Household Create / Rename modals
  const [createHouseholdOpen, setCreateHouseholdOpen] = useState(false);
  const [newHouseholdName, setNewHouseholdName] = useState('');
  const [newHouseholdOwnerId, setNewHouseholdOwnerId] = useState('');
  const [editingHousehold, setEditingHousehold] = useState<HouseholdSummary | null>(null);
  const [editHouseholdName, setEditHouseholdName] = useState('');

  const eligibleHouseholdOwners = useMemo(() => {
    const existingOwnerIds = new Set(households.map((h) => h.ownerUserId));
    return users.filter((u) => !existingOwnerIds.has(u.id));
  }, [households, users]);

  const createMutation = useMutation({
    mutationFn: () =>
      repository.adminCreateUser({
        email: newEmail.trim(),
        displayName: newDisplayName.trim(),
        password: newPassword,
        role: newRole,
        householdId: newHouseholdId || null,
        seedStarterZones: !newHouseholdId,
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setNewEmail('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('user');
      setNewHouseholdId('');
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      queryClient.invalidateQueries({ queryKey: ['adminHouseholds'] });
      toast.success('User created');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create user'),
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error('No user selected');
      return repository.adminUpdateUser(editing.id, {
        email: editEmail.trim(),
        displayName: editDisplayName.trim(),
        role: editRole,
        isActive: editActive,
        householdId: editHouseholdId || null,
      });
    },
    onSuccess: () => {
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      queryClient.invalidateQueries({ queryKey: ['adminHouseholds'] });
      toast.success('User updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed'),
  });

  const resetMutation = useMutation({
    mutationFn: () => {
      if (!resetTarget) throw new Error('No user selected');
      return repository.adminResetUserPassword(resetTarget.id, { newPassword: resetPassword });
    },
    onSuccess: () => {
      setResetTarget(null);
      setResetPassword('');
      toast.success('Password reset and active sessions revoked');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Password reset failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => repository.adminDeleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      queryClient.invalidateQueries({ queryKey: ['adminHouseholds'] });
      toast.success('User deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const createHouseholdMutation = useMutation({
    mutationFn: () =>
      repository.adminCreateHousehold({
        name: newHouseholdName.trim(),
        ownerUserId: newHouseholdOwnerId || eligibleHouseholdOwners[0]?.id || '',
      }),
    onSuccess: async () => {
      setCreateHouseholdOpen(false);
      setNewHouseholdName('');
      setNewHouseholdOwnerId('');
      setFormErrors({});
      queryClient.invalidateQueries({ queryKey: ['adminHouseholds'] });
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      await refreshSession();
      toast.success('Household grow scope created');
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Failed to create household'),
  });

  const updateHouseholdMutation = useMutation({
    mutationFn: () => {
      if (!editingHousehold) throw new Error('No household selected');
      return repository.adminUpdateHousehold(editingHousehold.id, {
        name: editHouseholdName.trim(),
      });
    },
    onSuccess: async () => {
      setEditingHousehold(null);
      setEditHouseholdName('');
      setFormErrors({});
      queryClient.invalidateQueries({ queryKey: ['adminHouseholds'] });
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      await refreshSession();
      toast.success('Household renamed');
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Failed to update household'),
  });

  const deleteHouseholdMutation = useMutation({
    mutationFn: (id: string) => repository.adminDeleteHousehold(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminHouseholds'] });
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      toast.success('Household deleted');
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Failed to delete household'),
  });

  if (currentUser?.role !== 'admin') {
    return (
      <Card className="py-10 text-center text-sm text-rose-700 dark:text-rose-300">
        Administrator permissions are required to view this page.
      </Card>
    );
  }

  function openEdit(u: AdminUserSummary) {
    setEditing(u);
    setEditEmail(u.email);
    setEditDisplayName(u.displayName);
    setEditRole(u.role);
    setEditActive(u.isActive);
    setEditHouseholdId(u.householdId ?? '');
    setFormErrors({});
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">User &amp; Household Admin</h1>
          <p className="text-xs text-fg-muted">
            Create users, manage shared household grow scopes, assign roles, and reset passwords
          </p>
        </div>
        {activeTab === 'users' ? (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add User
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={() => {
              setNewHouseholdName('');
              setNewHouseholdOwnerId(eligibleHouseholdOwners[0]?.id ?? '');
              setFormErrors({});
              setCreateHouseholdOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Household
          </Button>
        )}
      </div>

      {/* Users | Households Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Admin sections">
        <Button
          size="sm"
          role="tab"
          aria-selected={activeTab === 'users'}
          variant={activeTab === 'users' ? 'primary' : 'secondary'}
          onClick={() => setActiveTab('users')}
        >
          <User className="h-4 w-4" />
          Users ({users.length})
        </Button>
        <Button
          size="sm"
          role="tab"
          aria-selected={activeTab === 'households'}
          variant={activeTab === 'households' ? 'primary' : 'secondary'}
          onClick={() => setActiveTab('households')}
        >
          <Home className="h-4 w-4" />
          Households ({households.length})
        </Button>
      </div>

      {isLoading ? (
        <Card className="h-40 animate-pulse" />
      ) : activeTab === 'users' ? (
        <div className="space-y-2.5">
          {users.map((u) => {
            const isSelf = u.id === currentUser.id;
            return (
              <Card key={u.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-fg">{u.displayName}</span>
                    {isSelf ? <Badge tone="sky">You</Badge> : null}
                    <Badge tone={u.role === 'admin' ? 'violet' : 'neutral'}>
                      <Shield className="h-3 w-3" />
                      {u.role}
                    </Badge>
                    <Badge tone={u.isActive ? 'emerald' : 'rose'}>
                      {u.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                    {u.householdName && u.householdId ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab('households', u.householdId ?? undefined)}
                        title="Manage this household grow scope"
                        className="cursor-pointer"
                      >
                        <Badge tone="neutral" className="hover:border-brand-border hover:text-brand-text transition">
                          <Users className="h-3 w-3" />
                          {u.householdName}
                        </Badge>
                      </button>
                    ) : null}
                  </div>
                  <div className="text-xs text-fg-muted">
                    {u.email} · Last login: {formatRelativeTime(u.lastLoginAt)} · {u.plantCount}{' '}
                    plant(s)
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(u)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setResetTarget(u);
                      setResetPassword('');
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset PW
                  </Button>
                  {!isSelf ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9 text-rose-700 dark:text-rose-300"
                      aria-label={`Delete ${u.email}`}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Permanently delete user "${u.email}"? Any solo grow data owned by this user will be removed.`,
                          )
                        ) {
                          deleteMutation.mutate(u.id);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {households.map((h) => {
            const owner = users.find((u) => u.id === h.ownerUserId);
            const members = users.filter((u) => u.householdId === h.id);
            const canDelete = h.memberCount === 0;
            return (
              <Card
                key={h.id}
                className={`flex flex-wrap items-start justify-between gap-3 ${
                  focusHouseholdId === h.id ? 'border-brand ring-2 ring-brand/40' : ''
                }`}
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Home className="h-4 w-4 text-brand-text" />
                    <span className="font-semibold text-fg">{h.name}</span>
                    <Badge tone={h.memberCount > 0 ? 'emerald' : 'neutral'}>
                      <Users className="h-3 w-3" />
                      {h.memberCount} {h.memberCount === 1 ? 'member' : 'members'}
                    </Badge>
                  </div>
                  <div className="text-xs text-fg-muted">
                    Data owner: <span className="font-medium text-fg">{owner?.displayName ?? 'Unknown'}</span>
                    {owner?.email ? ` (${owner.email})` : ''}
                  </div>
                  {members.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {members.map((m) => (
                        <Badge key={m.id} tone="neutral">
                          {m.displayName}
                          {m.id === h.ownerUserId ? ' · Owner' : ''}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-fg-muted italic">
                      No members currently assigned to this household scope.
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingHousehold(h);
                      setEditHouseholdName(h.name);
                      setFormErrors({});
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Rename
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-rose-700 dark:text-rose-300"
                    disabled={!canDelete || deleteHouseholdMutation.isPending}
                    aria-label={`Delete household ${h.name}`}
                    title={
                      canDelete
                        ? `Delete household ${h.name}`
                        : 'Reassign or remove all members before deleting this household'
                    }
                    onClick={() => {
                      if (window.confirm(`Delete empty household "${h.name}"?`)) {
                        deleteHouseholdMutation.mutate(h.id);
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
          {households.length === 0 ? (
            <EmptyState
              icon={<Home className="h-6 w-6" />}
              title="No household grow scopes yet"
              description="Households let multiple users share tents, plants, and pheno hunts."
            />
          ) : null}
        </div>
      )}

      {/* Create User Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setFormErrors({});
        }}
        title="Add New User"
        subtitle="Fields marked with * are required"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const next: Record<string, string> = {};
            if (!newDisplayName.trim()) next.newDisplayName = 'Enter a display name.';
            if (!newEmail.trim() || !newEmail.includes('@')) next.newEmail = 'Enter a valid email address.';
            if (newPassword.length < 8) next.newPassword = 'Password must be at least 8 characters.';
            if (Object.keys(next).length > 0) {
              setFormErrors(next);
              return;
            }
            setFormErrors({});
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          {Object.keys(formErrors).length > 0 ? (
            <FormAlert tone="error" message="Please fix the highlighted fields below." />
          ) : null}
          <FormField label="Display Name" required error={formErrors.newDisplayName}>
            <Input
              error={Boolean(formErrors.newDisplayName)}
              value={newDisplayName}
              onChange={(e) => {
                setNewDisplayName(e.target.value);
                setFormErrors((p) => ({ ...p, newDisplayName: '' }));
              }}
              placeholder="Partner / Grower Name"
            />
          </FormField>
          <FormField label="Email" required error={formErrors.newEmail}>
            <Input
              type="email"
              error={Boolean(formErrors.newEmail)}
              value={newEmail}
              onChange={(e) => {
                setNewEmail(e.target.value);
                setFormErrors((p) => ({ ...p, newEmail: '' }));
              }}
              placeholder="user@gg.ca"
            />
          </FormField>
          <FormField label="Initial Password" required error={formErrors.newPassword} helperText="Minimum 8 characters.">
            <Input
              type="password"
              error={Boolean(formErrors.newPassword)}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setFormErrors((p) => ({ ...p, newPassword: '' }));
              }}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Role">
              <Select value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)}>
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Grow Workspace">
              <Select value={newHouseholdId} onChange={(e) => setNewHouseholdId(e.target.value)}>
                <option value="">Personal Isolated Grow (New)</option>
                {households.map((h) => (
                  <option key={h.id} value={h.id}>
                    Shared: {h.name} ({h.memberCount})
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <Button type="submit" className="w-full" disabled={createMutation.isPending}>
            Create User
          </Button>
        </form>
      </ModalDialog>

      {/* Edit User Modal */}
      <ModalDialog
        open={Boolean(editing)}
        onClose={() => {
          setEditing(null);
          setFormErrors({});
        }}
        title={`Edit User — ${editing?.displayName ?? ''}`}
        subtitle="Fields marked with * are required"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const next: Record<string, string> = {};
            if (!editDisplayName.trim()) next.editDisplayName = 'Display name is required.';
            if (!editEmail.trim() || !editEmail.includes('@')) next.editEmail = 'Valid email is required.';
            if (Object.keys(next).length > 0) {
              setFormErrors(next);
              return;
            }
            setFormErrors({});
            updateMutation.mutate();
          }}
          className="space-y-3"
        >
          {Object.keys(formErrors).length > 0 ? (
            <FormAlert tone="error" message="Please fix the highlighted fields below." />
          ) : null}
          <FormField label="Display Name" required error={formErrors.editDisplayName}>
            <Input
              error={Boolean(formErrors.editDisplayName)}
              value={editDisplayName}
              onChange={(e) => {
                setEditDisplayName(e.target.value);
                setFormErrors((p) => ({ ...p, editDisplayName: '' }));
              }}
            />
          </FormField>
          <FormField label="Email" required error={formErrors.editEmail}>
            <Input
              type="email"
              error={Boolean(formErrors.editEmail)}
              value={editEmail}
              onChange={(e) => {
                setEditEmail(e.target.value);
                setFormErrors((p) => ({ ...p, editEmail: '' }));
              }}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField label="Role">
              <Select value={editRole} onChange={(e) => setEditRole(e.target.value as UserRole)}>
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Account Status">
              <Select
                value={editActive ? 'active' : 'disabled'}
                onChange={(e) => setEditActive(e.target.value === 'active')}
              >
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </Select>
            </FormField>
          </div>
          <FormField label="Household Grow Scope">
            <Select value={editHouseholdId} onChange={(e) => setEditHouseholdId(e.target.value)}>
              <option value="">Personal Isolated Grow</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  Shared: {h.name} ({h.memberCount})
                </option>
              ))}
            </Select>
          </FormField>
          <Button type="submit" className="w-full" disabled={updateMutation.isPending}>
            Save Changes
          </Button>
        </form>
      </ModalDialog>

      {/* Reset Password Modal */}
      <ModalDialog
        open={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null);
          setFormErrors({});
        }}
        title={`Reset Password — ${resetTarget?.email ?? ''}`}
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (resetPassword.length < 8) {
              setFormErrors({ resetPassword: 'New password must be at least 8 characters.' });
              return;
            }
            setFormErrors({});
            resetMutation.mutate();
          }}
          className="space-y-3"
        >
          <p className="text-xs text-fg-muted">
            Setting a new password will immediately sign this user out of all active devices.
          </p>
          <FormField label="New Password" required error={formErrors.resetPassword} helperText="Minimum 8 characters.">
            <Input
              type="password"
              error={Boolean(formErrors.resetPassword)}
              value={resetPassword}
              onChange={(e) => {
                setResetPassword(e.target.value);
                setFormErrors({});
              }}
            />
          </FormField>
          <Button type="submit" className="w-full" disabled={resetMutation.isPending}>
            Reset Password
          </Button>
        </form>
      </ModalDialog>

      {/* Create Household Modal */}
      <ModalDialog
        open={createHouseholdOpen}
        onClose={() => {
          setCreateHouseholdOpen(false);
          setFormErrors({});
        }}
        title="Add Household Grow Scope"
        subtitle="Create a shared grow workspace owned by an existing user"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const next: Record<string, string> = {};
            if (!newHouseholdName.trim()) next.newHouseholdName = 'Enter a household name.';
            if (!(newHouseholdOwnerId || eligibleHouseholdOwners[0]?.id)) {
              next.newHouseholdOwnerId = 'Select an owner user.';
            }
            if (Object.keys(next).length > 0) {
              setFormErrors(next);
              return;
            }
            setFormErrors({});
            createHouseholdMutation.mutate();
          }}
          className="space-y-3"
        >
          {eligibleHouseholdOwners.length === 0 ? (
            <FormAlert
              tone="info"
              title="All users already own a household"
              message="Each user can own one grow scope. To create another isolated household, add a new user on the Users tab with 'Personal Isolated Grow (New)'."
            />
          ) : null}
          <FormField
            label="Household Name"
            required
            error={formErrors.newHouseholdName}
            helperText="Shown on member profiles and in the Household Grow Scope selector."
          >
            <Input
              error={Boolean(formErrors.newHouseholdName)}
              value={newHouseholdName}
              onChange={(e) => {
                setNewHouseholdName(e.target.value);
                setFormErrors((p) => ({ ...p, newHouseholdName: '' }));
              }}
              placeholder="e.g., Basement Tent Collective"
            />
          </FormField>
          <FormField
            label="Owner User"
            required
            error={formErrors.newHouseholdOwnerId}
            helperText="This user becomes the data owner and will be moved into the new household."
          >
            <Select
              error={Boolean(formErrors.newHouseholdOwnerId)}
              disabled={eligibleHouseholdOwners.length === 0}
              value={newHouseholdOwnerId || eligibleHouseholdOwners[0]?.id || ''}
              onChange={(e) => {
                setNewHouseholdOwnerId(e.target.value);
                setFormErrors((p) => ({ ...p, newHouseholdOwnerId: '' }));
              }}
            >
              {eligibleHouseholdOwners.length === 0 ? (
                <option value="">No eligible users available</option>
              ) : (
                eligibleHouseholdOwners.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} ({u.email})
                  </option>
                ))
              )}
            </Select>
          </FormField>
          <Button
            type="submit"
            className="w-full"
            disabled={eligibleHouseholdOwners.length === 0 || createHouseholdMutation.isPending}
          >
            Create Household
          </Button>
        </form>
      </ModalDialog>

      {/* Rename Household Modal */}
      <ModalDialog
        open={Boolean(editingHousehold)}
        onClose={() => {
          setEditingHousehold(null);
          setFormErrors({});
        }}
        title="Rename Household Grow Scope"
        subtitle="Updates the household label for all assigned members"
        variant="center"
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!editHouseholdName.trim()) {
              setFormErrors({ editHouseholdName: 'Household name is required.' });
              return;
            }
            setFormErrors({});
            updateHouseholdMutation.mutate();
          }}
          className="space-y-3"
        >
          <FormField label="Household Name" required error={formErrors.editHouseholdName}>
            <Input
              error={Boolean(formErrors.editHouseholdName)}
              value={editHouseholdName}
              onChange={(e) => {
                setEditHouseholdName(e.target.value);
                setFormErrors({});
              }}
              placeholder="e.g., Main Indoor Grow"
            />
          </FormField>
          <Button type="submit" className="w-full" disabled={updateHouseholdMutation.isPending}>
            Save Name
          </Button>
        </form>
      </ModalDialog>
    </div>
  );
}
