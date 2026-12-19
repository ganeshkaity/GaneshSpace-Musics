"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Check, ExternalLink, Lock, RefreshCw, Save } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import { AdminRowsSkeleton } from '../../components/admin/AdminSkeletons';
import { adminFetch, formatAdminDate } from '../../lib/admin/adminClient';
import {
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_AUTH_SETTINGS,
  DEFAULT_LATEST_APK_VERSION_CODE,
  DEFAULT_LATEST_APK_VERSION_NAME,
  isValidApkDownloadUrl,
  normalizeApkVersionCode,
  normalizeApkVersionName,
  normalizeAuthSettings,
} from '../../lib/auth/authSettings';
import { useAuth } from '../../context/AuthContext';

const AUTH_METHOD_OPTIONS = [
  {
    key: 'email',
    label: 'Email & Password',
    description: 'Mandatory primary authentication method (cannot be disabled).',
    mandatory: true,
  },
  {
    key: 'google',
    label: 'Google Sign-In',
    description: 'Show "Continue with Google" / "Sign up with Google" button.',
    mandatory: false,
  },
  {
    key: 'phone',
    label: 'Phone Number',
    description: 'Show "Continue with phone number" / "Sign up with phone number" button.',
    mandatory: false,
  },
  {
    key: 'facebook',
    label: 'Facebook Sign-In',
    description: 'Show "Continue with Facebook" / "Sign up with Facebook" button.',
    mandatory: false,
  },
  {
    key: 'apple',
    label: 'Apple Sign-In',
    description: 'Show "Continue with Apple" / "Sign up with Apple" button.',
    mandatory: false,
  },
];

const PASSWORD_RULE_OPTIONS = [
  {
    key: 'requireAlphabet',
    label: 'Require Alphabet Letter (A–Z or a–z)',
    description: 'Password must contain at least one alphabetic character.',
  },
  {
    key: 'requireUppercase',
    label: 'Require Capital Letter (A–Z)',
    description: 'Password must include at least one uppercase letter.',
  },
  {
    key: 'requireLowercase',
    label: 'Require Small Letter (a–z)',
    description: 'Password must include at least one lowercase letter.',
  },
  {
    key: 'requireNumber',
    label: 'Require Number (0–9)',
    description: 'Password must include at least one numeric digit.',
  },
  {
    key: 'requireSpecialChar',
    label: 'Require Special Character (# ? ! @ $ % ^ & *)',
    description: 'Password must include at least one symbol/special character.',
  },
  {
    key: 'requireNumberOrSpecial',
    label: 'Require Number or Special Character',
    description: 'Password must include at least 1 digit or 1 special symbol.',
  },
];

export default function AdminSettingsPage() {
  const { refreshAuthSettings } = useAuth();
  const [settings, setSettings] = useState(DEFAULT_AUTH_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [updatedBy, setUpdatedBy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/settings');
      setSettings(normalizeAuthSettings(res.settings));
      setUpdatedAt(res.updatedAt || null);
      setUpdatedBy(res.updatedBy || '');
    } catch (err) {
      setError(err?.message || 'Failed to load authentication settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const toggleMethod = (key) => {
    if (key === 'email') return; // Mandatory
    setSettings((prev) => ({
      ...prev,
      methods: {
        ...prev.methods,
        email: true,
        [key]: !prev.methods[key],
      },
    }));
  };

  const togglePasswordRule = (key) => {
    setSettings((prev) => ({
      ...prev,
      passwordRules: {
        ...prev.passwordRules,
        [key]: !prev.passwordRules[key],
      },
    }));
  };

  const handleMinLengthChange = (val) => {
    const clean = val === '' ? '' : Math.max(1, Math.min(64, Number(val) || 6));
    setSettings((prev) => ({
      ...prev,
      passwordRules: {
        ...prev.passwordRules,
        minLength: clean,
      },
    }));
  };

  const handleApkUrlChange = (val) => {
    setSettings((prev) => ({
      ...prev,
      apkDownloadUrl: val,
    }));
  };

  const handleApkVersionCodeChange = (val) => {
    const clean = val === '' ? '' : Math.max(1, Math.min(999999, Number(val) || 1));
    setSettings((prev) => ({
      ...prev,
      latestApkVersionCode: clean,
    }));
  };

  const handleApkVersionNameChange = (val) => {
    setSettings((prev) => ({
      ...prev,
      latestApkVersionName: val,
    }));
  };

  const handleSave = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const trimmedApkUrl = String(settings.apkDownloadUrl || '').trim();
      if (trimmedApkUrl && !isValidApkDownloadUrl(trimmedApkUrl)) {
        setError('Please enter a valid http:// or https:// APK download link.');
        setSaving(false);
        return;
      }
      const payload = normalizeAuthSettings({
        ...settings,
        apkDownloadUrl: trimmedApkUrl || DEFAULT_APK_DOWNLOAD_URL,
        latestApkVersionCode: normalizeApkVersionCode(settings.latestApkVersionCode),
        latestApkVersionName: normalizeApkVersionName(settings.latestApkVersionName),
        passwordRules: {
          ...settings.passwordRules,
          minLength: Math.max(6, Math.min(64, Number(settings.passwordRules.minLength) || 8)),
        },
      });
      const res = await adminFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSettings(normalizeAuthSettings(res.settings));
      setUpdatedAt(res.updatedAt || new Date().toISOString());
      setUpdatedBy(res.updatedBy || '');
      await refreshAuthSettings?.();
      setMessage('Settings saved and synced to Sign In / Sign Up and Download pages.');
    } catch (err) {
      setError(err?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setSettings(DEFAULT_AUTH_SETTINGS);
    setMessage('');
    setError('');
  };

  return (
    <AdminGuard>
      <AdminShell
        title="Setting"
        subtitle="Configure authentication providers, password rules, and the APK download link"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={loading || saving}
              className="px-3 py-1.5 border border-white/20 hover:border-white text-xs font-semibold text-neutral-200 hover:text-white transition cursor-pointer disabled:opacity-50"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={loadSettings}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 hover:border-[#1ed760] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Save size={13} />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        }
      >
        {error && (
          <div className="mb-5 border-l-2 border-rose-500 pl-3 py-1 text-xs sm:text-sm text-rose-400">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-5 border-l-2 border-[#1ed760] pl-3 py-1 text-xs sm:text-sm text-[#1ed760] flex items-center gap-2">
            <Check size={14} className="shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {loading ? (
          <AdminRowsSkeleton rows={8} />
        ) : (
          <form onSubmit={handleSave} className="space-y-10 max-w-4xl">
            {updatedAt && (
              <p className="text-xs text-neutral-500">
                Last updated {formatAdminDate(updatedAt)}
                {updatedBy ? ` by ${updatedBy}` : ''}
              </p>
            )}

            {/* 1. Authentication Methods */}
            <section className="space-y-3">
              <div className="border-b border-white/10 pb-2.5">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Authentication Methods
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Select which login and registration methods appear on the Sign In and Sign Up pages. Email login is mandatory.
                </p>
              </div>

              <div className="divide-y divide-white/10">
                {AUTH_METHOD_OPTIONS.map((opt) => {
                  const checked = opt.mandatory ? true : Boolean(settings.methods[opt.key]);
                  return (
                    <label
                      key={opt.key}
                      className={`py-3.5 flex items-start justify-between gap-4 ${
                        opt.mandatory ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{opt.label}</span>
                          {opt.mandatory ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#1ed760]">
                              <Lock size={11} /> Mandatory
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider ${
                                checked ? 'text-[#1ed760]' : 'text-neutral-500'
                              }`}
                            >
                              {checked ? 'Opted In' : 'Opted Out'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-400">{opt.description}</p>
                      </div>

                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={opt.mandatory}
                        onChange={() => toggleMethod(opt.key)}
                        className="mt-1 w-4 h-4 accent-[#1ed760] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      />
                    </label>
                  );
                })}
              </div>
            </section>

            {/* 2. Password Rules */}
            <section className="space-y-3">
              <div className="border-b border-white/10 pb-2.5">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Password Rules
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Configure requirements enforced during Sign Up password creation with real-time red/green validation feedback.
                </p>
              </div>

              <div className="divide-y divide-white/10">
                <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label
                      htmlFor="admin-min-password-len"
                      className="text-sm font-semibold text-white block"
                    >
                      Minimum Password Length
                    </label>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Minimum characters required (6 to 64). Default is 8.
                    </p>
                  </div>

                  <input
                    id="admin-min-password-len"
                    type="number"
                    min={6}
                    max={64}
                    value={settings.passwordRules.minLength}
                    onChange={(e) => handleMinLengthChange(e.target.value)}
                    className="w-28 px-3 py-1.5 bg-[#121212] border border-white/20 focus:border-[#1ed760] text-sm font-mono text-white focus:outline-none"
                  />
                </div>

                {PASSWORD_RULE_OPTIONS.map((rule) => {
                  const checked = Boolean(settings.passwordRules[rule.key]);
                  return (
                    <label
                      key={rule.key}
                      className="py-3.5 flex items-start justify-between gap-4 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-sm font-semibold text-white block">
                          {rule.label}
                        </span>
                        <p className="text-xs text-neutral-400">{rule.description}</p>
                      </div>

                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePasswordRule(rule.key)}
                        className="mt-1 w-4 h-4 accent-[#1ed760] shrink-0 cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>
            </section>

            {/* 3. APK Download Link */}
            <section className="space-y-3">
              <div className="border-b border-white/10 pb-2.5">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  APK Download link
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Edit the direct Android APK URL used by the Install button on the Download page (<code className="font-mono text-neutral-300">/install-app</code>) and manual fallback link (<code className="font-mono text-neutral-300">/success</code>).
                </p>
              </div>

              <div className="py-3.5 space-y-2.5">
                <label
                  htmlFor="admin-apk-download-url"
                  className="text-sm font-semibold text-white block"
                >
                  Download URL
                </label>

                <input
                  id="admin-apk-download-url"
                  type="url"
                  value={settings.apkDownloadUrl ?? ''}
                  onChange={(e) => handleApkUrlChange(e.target.value)}
                  placeholder={DEFAULT_APK_DOWNLOAD_URL}
                  className="w-full px-3 py-2 bg-[#121212] border border-white/20 focus:border-[#1ed760] text-xs sm:text-sm font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                />

                {settings.apkDownloadUrl?.trim() &&
                  !isValidApkDownloadUrl(settings.apkDownloadUrl) && (
                    <p className="text-xs text-rose-400">
                      Enter a valid URL starting with http:// or https://.
                    </p>
                  )}

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  {isValidApkDownloadUrl(settings.apkDownloadUrl) && (
                    <a
                      href={settings.apkDownloadUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[#1ed760] hover:underline font-semibold"
                    >
                      <ExternalLink size={12} />
                      <span>Test current link</span>
                    </a>
                  )}

                  {String(settings.apkDownloadUrl || '').trim() !== DEFAULT_APK_DOWNLOAD_URL && (
                    <button
                      type="button"
                      onClick={() => handleApkUrlChange(DEFAULT_APK_DOWNLOAD_URL)}
                      className="text-neutral-400 hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      Use default release URL
                    </button>
                  )}

                  <span className="text-neutral-500">
                    Leave empty to restore the default release link when saving.
                  </span>
                </div>

                <div className="pt-4 mt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-latest-apk-vc"
                      className="text-sm font-semibold text-white block"
                    >
                      Minimum Required Version Code
                    </label>
                    <p className="text-xs text-neutral-400">
                      Android TWA builds below this code are forced to <code className="font-mono text-neutral-300">/app-update</code>. Default is {DEFAULT_LATEST_APK_VERSION_CODE}.
                    </p>
                    <input
                      id="admin-latest-apk-vc"
                      type="number"
                      min={1}
                      max={999999}
                      value={settings.latestApkVersionCode ?? ''}
                      onChange={(e) => handleApkVersionCodeChange(e.target.value)}
                      className="w-32 px-3 py-1.5 bg-[#121212] border border-white/20 focus:border-[#1ed760] text-sm font-mono text-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-latest-apk-vname"
                      className="text-sm font-semibold text-white block"
                    >
                      Latest Version Label
                    </label>
                    <p className="text-xs text-neutral-400">
                      Shown on <code className="font-mono text-neutral-300">/install-app</code>, <code className="font-mono text-neutral-300">/success</code>, <code className="font-mono text-neutral-300">/app-update</code>, and <code className="font-mono text-neutral-300">/app-update/success</code>. Default is {DEFAULT_LATEST_APK_VERSION_NAME}.
                    </p>
                    <input
                      id="admin-latest-apk-vname"
                      type="text"
                      maxLength={24}
                      value={settings.latestApkVersionName ?? ''}
                      onChange={(e) => handleApkVersionNameChange(e.target.value)}
                      placeholder={DEFAULT_LATEST_APK_VERSION_NAME}
                      className="w-32 px-3 py-1.5 bg-[#121212] border border-white/20 focus:border-[#1ed760] text-sm font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </section>

            <div className="pt-2 border-t border-white/10 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-50"
              >
                <Save size={14} />
                <span>{saving ? 'Saving Settings...' : 'Save Settings'}</span>
              </button>
            </div>
          </form>
        )}
      </AdminShell>
    </AdminGuard>
  );
}
