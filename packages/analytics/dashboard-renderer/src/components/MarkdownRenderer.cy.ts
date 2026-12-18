import MarkdownRenderer from './MarkdownRenderer.vue'

describe('<MarkdownRenderer />', () => {
  const render = (content: string) => {
    cy.mount(MarkdownRenderer, { props: { content } })
  }

  it('renders markdown as HTML', () => {
    render('## Notes\n\nSome **bold** text and a [link](https://konghq.com).\n\n- first\n- second')

    cy.getTestId('markdown-renderer').within(() => {
      cy.get('h2').should('contain.text', 'Notes')
      cy.get('strong').should('have.text', 'bold')
      cy.get('a[href="https://konghq.com"]').should('have.text', 'link')
      cy.get('li').should('have.length', 2)
    })
  })

  it('does not run script tags', () => {
    cy.window().then((win) => {
      (win as any).markdownXss = false
    })

    render('<script>window.markdownXss = true</script>\n\nSafe text')

    cy.getTestId('markdown-renderer').should('contain.text', 'Safe text')
    cy.getTestId('markdown-renderer').find('script').should('not.exist')
    cy.window().its('markdownXss').should('equal', false)
  })

  it('does not keep inline event handlers', () => {
    render('<img src="x" onerror="window.markdownXss = true">')

    cy.getTestId('markdown-renderer').find('[onerror]').should('not.exist')
  })
})
