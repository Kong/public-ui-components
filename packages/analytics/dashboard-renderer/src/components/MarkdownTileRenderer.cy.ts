import MarkdownTileRenderer from './MarkdownTileRenderer.vue'

describe('<MarkdownTileRenderer />', () => {
  it('renders markdown content as HTML', () => {
    cy.mount(MarkdownTileRenderer, {
      props: {
        content: '## Hello World\n\nThis is **bold** text.',
      },
    })

    cy.getTestId('markdown-tile-renderer').should('exist')
    cy.getTestId('markdown-tile-renderer').find('h2').should('contain.text', 'Hello World')
    cy.getTestId('markdown-tile-renderer').find('strong').should('contain.text', 'bold')
  })

  it('renders paragraph text', () => {
    cy.mount(MarkdownTileRenderer, {
      props: {
        content: 'Plain paragraph text.',
      },
    })

    cy.getTestId('markdown-tile-renderer').should('contain.text', 'Plain paragraph text.')
  })

  it('does not execute injected script tags', () => {
    cy.mount(MarkdownTileRenderer, {
      props: {
        content: '<script>window.__xss = true</s' + 'cript>\n\nSafe content.',
      },
    })

    cy.getTestId('markdown-tile-renderer').find('script').should('not.exist')
    cy.window().then(win => {
      expect((win as any).__xss).to.equal(undefined)
    })
  })

  it('does not render inline event handlers', () => {
    cy.mount(MarkdownTileRenderer, {
      props: {
        content: '<img src="x" onerror="window.__xss2 = true">',
      },
    })

    cy.getTestId('markdown-tile-renderer').find('[onerror]').should('not.exist')
    cy.window().then(win => {
      expect((win as any).__xss2).to.equal(undefined)
    })
  })
})
