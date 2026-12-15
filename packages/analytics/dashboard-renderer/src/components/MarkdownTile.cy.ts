import MarkdownTile from './MarkdownTile.vue'

const content = '## Notes\n\nThis dashboard tracks **gateway** traffic.'

describe('<MarkdownTile />', () => {
  it('shows the content and no header when not editable', () => {
    cy.mount(MarkdownTile, {
      props: {
        context: { filters: [], editable: false },
        definition: { content },
        tileId: 'notes',
      },
    })

    cy.getTestId('markdown-tile-notes').should('exist')
    cy.getTestId('markdown-tile-renderer').find('h2').should('contain.text', 'Notes')
    cy.getTestId('tile-actions-notes').should('not.exist')
  })

  it('offers duplicate and delete, but no edit button, when editable', () => {
    const onDuplicate = cy.spy().as('duplicate')
    const onRemove = cy.spy().as('remove')

    cy.mount(MarkdownTile, {
      props: {
        context: { filters: [], editable: true },
        definition: { content },
        tileId: 'notes',
        onDuplicateTile: onDuplicate,
        onRemoveTile: onRemove,
      },
    })

    cy.getTestId('tile-actions-notes').should('exist')
    cy.getTestId('edit-tile-notes').should('not.exist')

    cy.getTestId('kebab-action-menu-notes').click()
    cy.getTestId('duplicate-tile-notes').click()
    cy.get('@duplicate').should('have.been.calledOnce')

    cy.getTestId('kebab-action-menu-notes').click()
    cy.getTestId('remove-tile-notes').click()
    cy.get('@remove').should('have.been.calledOnce')
  })

  it('hides the header when actions are hidden', () => {
    cy.mount(MarkdownTile, {
      props: {
        context: { filters: [], editable: true },
        definition: { content },
        hideActions: true,
        tileId: 'notes',
      },
    })

    cy.getTestId('tile-actions-notes').should('not.exist')
    cy.getTestId('markdown-tile-renderer').should('contain.text', 'gateway')
  })
})
