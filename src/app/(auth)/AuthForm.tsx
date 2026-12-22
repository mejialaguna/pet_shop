'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { FiArrowRight, FiEye, FiEyeOff } from 'react-icons/fi';

import { login } from '@/actions/user/login';
import { signUpUser } from '@/actions/user/signUp';
import { TSignup } from '@/lib/validations';

function destination(callbackUrl?: string) {
  if (callbackUrl) {
    try {
      const { pathname, origin } = new URL(callbackUrl, window.location.origin);
      if (origin === window.location.origin && ['/app/account', '/app/dashboard'].includes(pathname))
        return pathname;
    } catch {
      // Ignore a malformed callback and use the dashboard.
    }
  }
  return '/app/dashboard';
}

export default function AuthForm({
  signup = false,
  callbackUrl,
}: {
  signup?: boolean;
  callbackUrl?: string;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [visible, setVisible] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TSignup & { confirmPassword: string }>();
  const Icon = visible ? FiEyeOff : FiEye;
  const submit = handleSubmit(async ({ name, email, password }) => {
    try {
      const response = signup
        ? await signUpUser({ name, email, password })
        : await login({ email, password });
      if (!response.ok) {
        setError('root', { message: response.message || 'Please try again.' });
        return;
      }
      window.location.replace(destination(callbackUrl));
    } catch {
      setError('root', { message: 'Could not connect. Please try again.' });
    }
  });
  return (
    <>
      <h1>{signup ? 'Create an account' : 'Welcome back'}</h1>
      <p>{signup ? 'Sign up to continue to lifetime access checkout.' : 'Log in to manage your daycare.'}</p>
      <form method="post" onSubmit={submit} className="fields">
        {signup && (
          <label>
            Full name
            <input
              placeholder="Jamie Green"
              autoComplete="name"
              maxLength={100}
              aria-invalid={!!errors.name}
              {...register('name', { validate: (value) => !!value.trim() || 'Enter your name.' })}
            />
            {errors.name && <small role="alert">{errors.name.message}</small>}
          </label>
        )}
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={100}
            aria-invalid={!!errors.email}
            {...register('email', { required: 'Enter your email address.' })}
          />
          {errors.email && <small role="alert">{errors.email.message}</small>}
        </label>
        <div>
          <label htmlFor="password">Password</label>
          <div className="password-field">
            <input
              id="password"
              type={visible ? 'text' : 'password'}
              placeholder={signup ? 'Create a password' : 'Enter your password'}
              autoComplete={signup ? 'new-password' : 'current-password'}
              maxLength={100}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password && 'password-error'}
              {...register('password', { required: 'Enter a password.' })}
            />
            <button
              type="button"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}
            >
              <Icon />
            </button>
          </div>
          {errors.password && (
            <small id="password-error" role="alert">
              {errors.password.message}
            </small>
          )}
        </div>
        {signup && (
          <label>
            Confirm password
            <input
              type={visible ? 'text' : 'password'}
              placeholder="Repeat your password"
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              {...register('confirmPassword', {
                validate: (value, data) => value === data.password || 'Passwords do not match.',
              })}
            />
            {errors.confirmPassword && <small role="alert">{errors.confirmPassword.message}</small>}
          </label>
        )}
        {errors.root && <small role="alert">{errors.root.message}</small>}
        <button className="btn" type="submit" disabled={!ready || isSubmitting}>
          {isSubmitting ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
          <FiArrowRight />
        </button>
      </form>
      <p className="switch">
        {signup ? 'Already have an account?' : 'New to PetCare?'}{' '}
        <Link href={signup ? '/login' : '/signup'}>{signup ? 'Log in' : 'Sign up'}</Link>
      </p>
    </>
  );
}
