/**
 * Exclamation-in-a-circle icon of something that went wrong.
 */
export const AlertIcon = () => {
  return () => {
    return (
      <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.75v5" />
        <path d="M12 16.25h.01" stroke-width="2.2" />
      </svg>
    );
  };
};
