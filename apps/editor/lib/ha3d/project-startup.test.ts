import { expect, test } from 'bun:test'
import { dashboardStartupProject } from './project-startup'

test('startup selects the last existing project or the first and handles an empty list', () => {
  const projects = [{ id: 'first' }, { id: 'last' }]
  expect(dashboardStartupProject(projects, 'last')).toBe('last')
  expect(dashboardStartupProject(projects, null)).toBe('first')
  expect(dashboardStartupProject(projects, 'deleted')).toBe('first')
  expect(dashboardStartupProject([], 'deleted')).toBeNull()
})
