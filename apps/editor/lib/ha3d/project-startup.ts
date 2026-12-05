export function dashboardStartupProject(
  projects: readonly { id: string }[],
  lastId: string | null,
) {
  return projects.find((project) => project.id === lastId)?.id ?? projects[0]?.id ?? null
}
