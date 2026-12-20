import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, Shield, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  USER_ROLES,
  type AdminUserSummary,
  type UserRole,
} from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime } from '../../lib/cn';
import { ModalDialog } from '../../components/ui/ModalDialog';
import {
  Badge,
  Button,
  Card,
  FormAlert,
  FormField,
  Input,
  Select,
} from '../../components/ui/primitives';

export function AdminUsersPage() {
  const { repository, user: currentUser, mode } = useRepository();
  const queryClient = useQueryClient();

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
            Create users, assign shared household grows or isolated personal grows, manage roles,
            and reset passwords
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add User
        </Button>
      </div>

      {isLoading ? (
        <Card className="h-40 animate-pulse" />
      ) : (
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
                    {u.householdName ? (
                      <Badge tone="neutral">
                        <Users className="h-3 w-3" />
                        {u.householdName}
                      </Badge>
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
    </div>
  );
}
