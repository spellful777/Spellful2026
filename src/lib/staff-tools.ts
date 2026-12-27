/** Where each platform role manages the site. The pages and their APIs check the role again. */
const TOOLS: Record<string, { label: string; to: string }> = {
  owner: { label: 'Owner tools', to: '/admin/command-center' },
  admin: { label: 'Admin tools', to: '/admin/command-center' },
  moderator: { label: 'Moderator queue', to: '/admin/moderator' },
  support: { label: 'Support applications', to: '/admin/applications' },
};

export function staffTools(user: object | null | undefined) {
  return TOOLS[(user as { platformRole?: string } | null | undefined)?.platformRole ?? ''];
}
