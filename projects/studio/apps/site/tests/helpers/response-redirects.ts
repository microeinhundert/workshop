/**
 * The status and location of a redirect a Studio response answers with.
 */
export const redirectOf = (response: Response) => {
  return {
    location: response.headers.get('location'),
    status: response.status,
  };
};
