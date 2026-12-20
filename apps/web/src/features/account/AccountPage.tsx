import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Laptop, LogOut, Palette, Shield, User } from 'lucide-react';
import { toast } from 'sonner';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime } from '../../lib/cn';
import { Badge, Button, Card, Input } from '../../components/ui/primitives';
import { ThemeSegmentedControl } from '../../components/ui/ThemeToggle';

export function AccountPage() {
  const { repository, user, mode, refreshSession } = useRepository();
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [emailConfirmPassword, setEmailConfirmPassword] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setEmail(user.email);
    }
  }, [user]);

  const { data: sessions = [] } = useQuery({
    queryKey: ['accountSessions', mode],
    queryFn: () => repository.listSessions(),
  });

  const emailChanged = user ? email.trim().toLowerCase() !== user.email.toLowerCase() : false;

  const profileMutation = useMutation({
    mutationFn: () =>
      repository.updateProfile({
        displayName: displayName.trim(),
        ...(emailChanged
          ? { email: email.trim().toLowerCase(), currentPassword: emailConfirmPassword }
          : {}),
      }),
    onSuccess: async () => {
      setEmailConfirmPassword('');
      await refreshSession();
      toast.success('Profile updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Profile update failed'),
  });

  const passwordMutation = useMutation({
    mutationFn: () => {
      if (newPassword !== confirmPassword) {
        throw new Error('New passwords do not match');
      }
      return repository.changePassword({ currentPassword, newPassword });
    },
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      queryClient.invalidateQueries({ queryKey: ['accountSessions'] });
      toast.success('Password updated and other sessions revoked');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Password change failed'),
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => repository.revokeSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accountSessions'] });
      toast.success('Session revoked');
    },
  });

  const revokeAllMutation = useMutation({
    mutationFn: () => repository.revokeAllOtherSessions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accountSessions'] });
      toast.success('Signed out all other devices');
    },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-fg">Account &amp; Security</h1>
        <p className="text-xs text-fg-muted">
          Manage your profile, password, and active mobile/desktop sessions
        </p>
      </div>

      {/* Appearance */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Palette className="h-4 w-4 text-brand-text" />
          <span>Appearance</span>
        </div>
        <p className="text-xs text-fg-muted">
          Choose how Garden Guardian looks on this device. System follows your OS preference and
          defaults to Dark when unset.
        </p>
        <ThemeSegmentedControl />
      </Card>

      {/* Profile */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <User className="h-4 w-4 text-brand-text" />
            <span>Profile</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge tone={user?.role === 'admin' ? 'violet' : 'neutral'}>
              <Shield className="h-3 w-3" />
              {user?.role ?? 'user'}
            </Badge>
            {user?.householdName ? <Badge tone="emerald">{user.householdName}</Badge> : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Display Name</label>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Email</label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>

        {emailChanged ? (
          <div className="space-y-1">
            <label className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Current Password (required to confirm email change)
            </label>
            <Input
              type="password"
              value={emailConfirmPassword}
              onChange={(e) => setEmailConfirmPassword(e.target.value)}
            />
          </div>
        ) : null}

        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={!displayName.trim() || profileMutation.isPending}
            onClick={() => profileMutation.mutate()}
          >
            Save Profile
          </Button>
        </div>
      </Card>

      {/* Change Password */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <KeyRound className="h-4 w-4 text-brand-text" />
          <span>Change Password</span>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-fg-muted">Current Password</label>
          <Input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">New Password (min 8 chars)</label>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-fg-muted">Confirm New Password</label>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={
              !currentPassword || newPassword.length < 8 || passwordMutation.isPending
            }
            onClick={() => passwordMutation.mutate()}
          >
            Update Password
          </Button>
        </div>
      </Card>

      {/* Active Sessions */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Laptop className="h-4 w-4 text-brand-text" />
            <span>Active Sessions ({sessions.length})</span>
          </div>
          {sessions.filter((s) => !s.isCurrent).length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={revokeAllMutation.isPending}
              onClick={() => revokeAllMutation.mutate()}
            >
              <LogOut className="h-3.5 w-3.5" />
              Revoke Other Devices
            </Button>
          ) : null}
        </div>

        <div className="space-y-2">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium text-fg">
                    {s.userAgent || 'Unknown Device'}
                  </span>
                  {s.isCurrent ? <Badge tone="emerald">Current</Badge> : null}
                </div>
                <div className="mt-0.5 text-fg-muted">
                  Signed in {formatRelativeTime(s.createdAt)} · Expires{' '}
                  {new Date(s.expiresAt).toLocaleDateString()}
                </div>
              </div>
              {!s.isCurrent ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-rose-700 dark:text-rose-300"
                  onClick={() => revokeMutation.mutate(s.id)}
                >
                  Revoke
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
