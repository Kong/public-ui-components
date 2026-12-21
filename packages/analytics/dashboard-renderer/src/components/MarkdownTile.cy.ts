import type { DashboardRendererContext } from '../types'

import MarkdownTile from './MarkdownTile.vue'

const TILE_ID = 'notes'

describe('<MarkdownTile />', () => {
  const render = ({
    editable = true,
    hideActions = false,
    isFullscreen = false,
  }: {
    editable?: boolean
    hideActions?: boolean
    isFullscreen?: boolean
  } = {}) => {
    const context: DashboardRendererContext = { filters: [], editable }

    cy.mount(MarkdownTile, {
      props: {
        context,
        definition: { content: '## Notes\n\nSome **context**.' },
        hideActions,
        isFullscreen,
        tileId: TILE_ID,
        onDuplicateTile: cy.spy().as('duplicate'),
        onEditTile: cy.spy().as('edit'),
        onRemoveTile: cy.spy().as('remove'),
      },
    })
  }

  it('shows the content without a header when not editable', () => {
    render({ editable: false })

    cy.getTestId('markdown-renderer').should('contain.text', 'Notes')
    cy.getTestId(`markdown-tile-${TILE_ID}`).find('.tile-header').should('not.exist')
    cy.getTestId(`edit-tile-${TILE_ID}`).should('not.exist')
  })

  it('emits duplicate and remove from the menu when editable', () => {
    render()

    cy.getTestId('markdown-renderer').should('contain.text', 'Notes')
    cy.getTestId(`kebab-action-menu-${TILE_ID}`).click()
    cy.getTestId(`duplicate-tile-${TILE_ID}`).click()
    cy.get('@duplicate').should('have.been.calledOnce')

    cy.getTestId(`kebab-action-menu-${TILE_ID}`).click()
    cy.getTestId(`remove-tile-${TILE_ID}`).click()
    cy.get('@remove').should('have.been.calledOnce')
  })

  it('emits edit from the edit button when editable', () => {
    render()

    cy.getTestId(`edit-tile-${TILE_ID}`).click()
    cy.get('@edit').should('have.been.calledOnce')
  })

  it('hides the header when actions are hidden', () => {
    render({ hideActions: true })

    cy.getTestId('markdown-renderer').should('exist')
    cy.getTestId(`kebab-action-menu-${TILE_ID}`).should('not.exist')
  })

  it('hides the header in fullscreen', () => {
    render({ isFullscreen: true })

    cy.getTestId('markdown-renderer').should('exist')
    cy.getTestId(`kebab-action-menu-${TILE_ID}`).should('not.exist')
  })
})
