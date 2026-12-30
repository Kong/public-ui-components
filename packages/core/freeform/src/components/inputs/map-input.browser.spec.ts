import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { KInput } from '@kong/kongponents'
import '@kong/design-tokens/themes/mono-lime-day.css'
import { renderComponent } from '@test-utils/browser'
import { MapInput, type MapEntry } from '../../index'

const first = { id: 1, key: 'name', value: 'one' }
const second = { id: 'b', key: '', value: 'two' }

async function renderInput(initialEntries: MapEntry[], separator?: string, value?: InstanceType<typeof MapInput>['$slots']['value']) {
  const entries = ref(initialEntries)
  const screen = await renderComponent(() => h(MapInput, {
    modelValue: entries.value,
    separator,
    'onUpdate:modelValue': next => {
      entries.value = next
    },
  }, { value }))
  return { entries, screen }
}

describe('MapInput', () => {
  it('keeps duplicate and incomplete entries, their order and their DOM identity without a form', async () => {
    const { entries, screen } = await renderInput([first, second])
    const keys = screen.getByCss('input[placeholder="Key"]')
    const values = screen.getByCss('input[placeholder="Value"]')
    const secondKey = keys.nth(1).element()

    await keys.nth(1).fill('name')
    await values.first().clear()
    expect(entries.value).toEqual([{ id: 1, key: 'name', value: '' }, { id: 'b', key: 'name', value: 'two' }])
    expect(first.value).toBe('one')
    expect(second.key).toBe('')

    await screen.getByRole('button', { name: 'Remove entry' }).first().click()
    expect(keys.first().element()).toBe(secondKey)
    expect(entries.value).toEqual([{ id: 'b', key: 'name', value: 'two' }])

    entries.value = [first, second]
    await expect.element(keys.nth(1)).toHaveValue('')
    expect(keys.nth(1).element()).toBe(secondKey)
    await expect.element(values.first()).toHaveValue('one')
  })

  it('adds distinct blank entries and moves focus on Add and Enter', async () => {
    const { entries, screen } = await renderInput([])
    await screen.getByRole('button', { name: 'Add entry' }).click()
    const inputs = screen.getByRole('textbox')
    await expect.element(inputs.first()).toHaveFocus()
    await userEvent.type(inputs.nth(1), '{Enter}')
    await expect.element(inputs.nth(2)).toHaveFocus()
    expect(entries.value).toEqual([
      { id: expect.any(String), key: '', value: '' },
      { id: expect.any(String), key: '', value: '' },
    ])
    expect(entries.value[1].id).not.toBe(entries.value[0].id)
  })

  it('moves from the key to its value and then to the next key on Enter', async () => {
    const { entries, screen } = await renderInput([first, second], ':')
    const inputs = screen.getByRole('textbox')
    await userEvent.type(inputs.first(), '{Enter}')
    await expect.element(inputs.nth(1)).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect.element(inputs.nth(2)).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect.element(inputs.last()).toHaveFocus()
    expect(entries.value).toEqual([first, second])
  })

  it('disables both inputs and both actions', async () => {
    const screen = await renderComponent(MapInput, { props: { modelValue: [first], disabled: true } })
    await expect.element(screen.getByRole('textbox').first()).toBeDisabled()
    await expect.element(screen.getByRole('textbox').last()).toBeDisabled()
    await expect.element(screen.getByRole('button', { name: 'Add entry' })).toBeDisabled()
    await expect.element(screen.getByRole('button', { name: 'Remove entry' })).toBeDisabled()
  })

  it('renders a text separator and focuses the first usable control to edit a custom value', async () => {
    const { entries, screen } = await renderInput([first], '<b>:</b>', ({ entry, updateValue }) => [
      h('input', { type: 'hidden' }),
      h('input', { style: { visibility: 'hidden' } }),
      h('button', { onClick: () => updateValue('two') }, entry.value),
      h('button', 'Clear'),
    ])
    await expect.element(screen.getByText('<b>:</b>')).toBeVisible()
    const value = screen.getByRole('button', { name: 'one' })
    await userEvent.type(screen.getByRole('textbox'), '{Enter}')
    await expect.element(value).toHaveFocus()
    await value.click()
    await expect.element(screen.getByRole('button', { name: 'two' })).toBeVisible()
    expect(entries.value).toEqual([{ ...first, value: 'two' }])
  })

  it('keeps a plain row and its controls at the themed input height', async () => {
    const screen = await renderComponent(MapInput, {
      props: { modelValue: [first], separator: ':' },
      attrs: { 'data-kui-theme': 'mono-lime-day' },
    })
    const key = screen.getByRole('textbox').first().element().getBoundingClientRect()
    for (const control of [
      screen.getByCss('.ff-map-field-item'),
      screen.getByText(':'),
      screen.getByRole('button', { name: 'Remove entry' }),
    ]) {
      const rect = control.element().getBoundingClientRect()
      expect(rect.top).toBe(key.top)
      expect(rect.height).toBe(key.height)
    }
  })

  it.each([600, 320])('aligns the controls above wrapping value errors at %ipx', async width => {
    const separator = ref<string>()
    const screen = await renderComponent(() => h(MapInput, {
      modelValue: [first],
      separator: separator.value,
      style: { width: `${width}px` },
    }, {
      value: () => h(KInput, { error: true, errorMessage: 'Long error message that wraps onto multiple lines below the input.' }),
    }))
    const row = screen.getByCss('.ff-map-field-item').element()
    const inputs = screen.getByRole('textbox')
    const remove = screen.getByRole('button', { name: 'Remove entry' })
    const divider = screen.getByCss('.ff-map-field-separator')
    const bounds = () => inputs.first().element().getBoundingClientRect()
    const plain = bounds()
    expect(divider.elements()).toHaveLength(0)
    expect(row.clientHeight).toBeGreaterThan(plain.height)
    expect(remove.element().getBoundingClientRect().height).toBe(plain.height)

    separator.value = ''
    await expect.element(divider).not.toBeInTheDocument()
    expect(bounds().width).toBe(plain.width)

    separator.value = ':'
    await expect.element(divider).toHaveTextContent(':')
    const key = bounds()
    const value = inputs.last().element().getBoundingClientRect()
    expect(key.width).toBeCloseTo(value.width, 0)
    expect(key.width).toBeLessThan(plain.width)
    expect(row.scrollWidth).toBeLessThanOrEqual(width)
    for (const control of [divider, remove]) {
      const rect = control.element().getBoundingClientRect()
      expect(rect.top + rect.height / 2).toBe(key.top + key.height / 2)
    }
  })
})
