////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createApi } from '@reduxjs/toolkit/query/react';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { baseQuery } from './baseQuery';
////////////////////////////////////////////////////////////////////////////////////////??

export const TAG_TYPES = ['Account', 'Downloads'] as const;

/**
 * The one cache for everything the editor reads from the API. The context a resource belongs to adds its endpoints. The
 * open document is not here: the server knows nothing of it (docs/adrs/0005).
 */
export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: TAG_TYPES,
  endpoints: () => ({}),
});
