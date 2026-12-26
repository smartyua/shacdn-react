import React, { createContext, forwardRef, useCallback, useContext, useMemo, useState } from 'react';
import styles from './Avatar.module.scss';

type AvatarImageStatus = 'idle' | 'loading' | 'loaded' | 'error';

type AvatarContextValue = {
  status: AvatarImageStatus;
  setStatus: (status: AvatarImageStatus) => void;
};

const AvatarContext = createContext<AvatarContextValue | null>(null);

export type AvatarProps = React.HTMLAttributes<HTMLDivElement> & {
  size?: 'sm' | 'default' | 'lg';
}

export type AvatarImageProps = React.ImgHTMLAttributes<HTMLImageElement>;

export type AvatarFallbackProps = React.HTMLAttributes<HTMLDivElement>;

export type AvatarBadgeProps = React.HTMLAttributes<HTMLDivElement>;

export type AvatarGroupProps = React.HTMLAttributes<HTMLDivElement>;

export type AvatarGroupCountProps = React.HTMLAttributes<HTMLDivElement>;

export const Avatar = forwardRef<HTMLDivElement, AvatarProps>(
  ({ className = '', size = 'default', children, ...props }, ref) => {
    const [status, setStatusState] = useState<AvatarImageStatus>('idle');
    const setStatus = useCallback((next: AvatarImageStatus) => {
      setStatusState(prev => (prev === next ? prev : next));
    }, []);
    const ctx = useMemo(() => ({ status, setStatus }), [status, setStatus]);

    return (
      <AvatarContext.Provider value={ctx}>
        <div
          ref={ref}
          className={`${styles.avatar} ${styles[size]} ${className}`}
          {...props}
        >
          {children}
        </div>
      </AvatarContext.Provider>
    );
  }
);

Avatar.displayName = 'Avatar';

export const AvatarImage = forwardRef<HTMLImageElement, AvatarImageProps>(
  ({ className = '', alt, src, onLoad, onError, ...props }, ref) => {
    const ctx = useContext(AvatarContext);
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
    const [prevSrc, setPrevSrc] = useState<string | undefined>(src);

    if (src !== prevSrc) {
      setPrevSrc(src);
      ctx?.setStatus(src ? 'loading' : 'error');
    }

    const hasError = !src || failedSrc === src;
    const isLoaded = Boolean(src) && loadedSrc === src;

    const handleLoad = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
      if (e.currentTarget.getAttribute('src') === src) {
        setLoadedSrc(src ?? null);
        ctx?.setStatus('loaded');
      }
      onLoad?.(e);
    };

    const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
      if (e.currentTarget.getAttribute('src') === src) {
        setFailedSrc(src ?? null);
        ctx?.setStatus('error');
      }
      onError?.(e);
    };

    if (hasError) return null;

    return (
      <img
        ref={ref}
        src={src}
        alt={alt}
        data-loaded={isLoaded ? 'true' : undefined}
        className={`${styles.avatarImage} ${className}`}
        onLoad={handleLoad}
        onError={handleError}
        {...props}
      />
    );
  }
);

AvatarImage.displayName = 'AvatarImage';

export const AvatarFallback = forwardRef<HTMLDivElement, AvatarFallbackProps>(
  ({ className = '', ...props }, ref) => {
    const ctx = useContext(AvatarContext);
    if (ctx?.status === 'loaded') {
      return null;
    }

    return (
      <div
        ref={ref}
        className={`${styles.avatarFallback} ${className}`}
        {...props}
      />
    );
  }
);

AvatarFallback.displayName = 'AvatarFallback';

export const AvatarBadge = forwardRef<HTMLDivElement, AvatarBadgeProps>(
  ({ className = '', ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`${styles.avatarBadge} ${className}`}
        {...props}
      />
    );
  }
);

AvatarBadge.displayName = 'AvatarBadge';

export const AvatarGroup = forwardRef<HTMLDivElement, AvatarGroupProps>(
  ({ className = '', children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`${styles.avatarGroup} ${className}`}
        {...props}
      >
        {children}
      </div>
    );
  }
);

AvatarGroup.displayName = 'AvatarGroup';

export const AvatarGroupCount = forwardRef<HTMLDivElement, AvatarGroupCountProps>(
  ({ className = '', ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`${styles.avatarGroupCount} ${className}`}
        {...props}
      />
    );
  }
);

AvatarGroupCount.displayName = 'AvatarGroupCount';
