// Cypress component test spec file
import { defineComponent, h, useTemplateRef } from 'vue'
import { useStickyLayers } from './useStickyLayers'

// In a scroll container with a padding of its own: an always-shown layer at the bottom,
// one above it, then one with a gap below it
const Layers = defineComponent({
  props: {
    enabled: { type: Boolean, default: true },
    showMiddle: { type: Boolean, default: false },
    showTop: { type: Boolean, default: false },
  },
  setup(props) {
    const root = useTemplateRef<HTMLElement>('root')
    const { bottoms } = useStickyLayers({
      enabled: () => props.enabled,
      root,
      layers: [
        { selector: '.bottom' },
        { selector: '.middle', shows: () => props.showMiddle },
        { selector: '.top', shows: () => props.showTop, gap: 8 },
      ],
    })
    // A string style: Vue sets an object style again on each render, padding included
    return () => h('div', {
      'data-testid': 'scroll-host',
      style: 'height: 100vh; overflow-y: auto; scroll-padding-bottom: 4px',
    }, [
      h('div', { ref: 'root' }, [
        h('div', { 'data-testid': 'bottoms' }, bottoms.value.join(',')),
        h('div', { class: 'bottom', style: { height: '40px' } }),
        props.showMiddle ? h('div', { class: 'middle', style: { height: '20px' } }) : null,
        props.showTop ? h('div', { class: 'top', style: { height: '30px' } }) : null,
      ]),
    ])
  },
})

describe('useStickyLayers', () => {
  const shouldPadBy = (padding: string) => {
    cy.getTestId('scroll-host').should(host => expect((Cypress.$(host)[0] as HTMLElement).style.scrollPaddingBottom).to.equal(padding))
  }

  it('stacks the layers that show, and pads the scroll container by the height they cover', () => {
    cy.mount(Layers).then(({ wrapper }) => {
      cy.getTestId('bottoms').should('have.text', '0,40,48')
      shouldPadBy('40px')

      cy.then(() => wrapper.setProps({ showMiddle: true }))
      cy.getTestId('bottoms').should('have.text', '0,40,68')
      shouldPadBy('60px')

      // With the gap below the top layer
      cy.then(() => wrapper.setProps({ showTop: true }))
      cy.getTestId('bottoms').should('have.text', '0,40,68')
      shouldPadBy('98px')

      cy.then(() => wrapper.setProps({ showMiddle: false }))
      cy.getTestId('bottoms').should('have.text', '0,40,48')
      shouldPadBy('78px')
    })
  })

  it('gives the scroll container its own padding back when disabled', () => {
    cy.mount(Layers).then(({ wrapper }) => {
      shouldPadBy('40px')

      cy.then(() => wrapper.setProps({ enabled: false }))
      shouldPadBy('4px')
    })
  })
})
