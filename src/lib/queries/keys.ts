/** Central list of React Query cache keys, so invalidation stays consistent. */
export const queryKeys = {
  reference: {
    locations: ['reference', 'locations'] as const,
    categories: ['reference', 'categories'] as const,
    categoryCounts: (userBookIds: string[]) => ['reference', 'categoryCounts', userBookIds] as const,
  },
  library: {
    all: ['library'] as const,
    list: (userId: string) => ['library', 'list', userId] as const,
    entry: (id: string) => ['library', 'entry', id] as const,
  },
  listings: {
    all: ['listings'] as const,
    list: (filters: unknown) => ['listings', 'list', filters] as const,
    detail: (id: string) => ['listings', 'detail', id] as const,
    photos: (userBookId: string) => ['listings', 'photos', userBookId] as const,
  },
  search: {
    authors: (query: string) => ['search', 'authors', query] as const,
  },
  household: {
    mine: (userId: string) => ['household', 'mine', userId] as const,
  },
  appConfig: {
    latestAndroidVersion: ['appConfig', 'latestAndroidVersion'] as const,
  },
  wishlist: {
    all: ['wishlist'] as const,
    list: (userId: string) => ['wishlist', 'list', userId] as const,
  },
  readingActivity: {
    mine: (userId: string) => ['readingActivity', 'mine', userId] as const,
    pages: (userId: string) => ['readingActivity', 'pages', userId] as const,
  },
  partners: {
    all: ['partners'] as const,
    settings: (userId: string) => ['partners', 'settings', userId] as const,
    friends: (userId: string) => ['partners', 'friends', userId] as const,
    global: (userId: string, limit: number) => ['partners', 'global', userId, limit] as const,
    search: (userId: string, query: string) => ['partners', 'search', userId, query] as const,
    requests: (userId: string) => ['partners', 'requests', userId] as const,
    readersNow: ['partners', 'readersNow'] as const,
    invites: (userId: string) => ['partners', 'invites', userId] as const,
    members: (sessionId: string) => ['partners', 'members', sessionId] as const,
  },
} as const;
