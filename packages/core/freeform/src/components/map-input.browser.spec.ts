import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { KInput } from '@kong/kongponents'
import { renderComponent } from '@test-utils/browser'
import { MapInput, type MapInputRow } from '../index'

const first = { id: 1, key: 'name', value: 'one' }
const second = { id: 'b', key: '', value: 'two' }

async function renderInput(initialRows: MapInputRow[], separator?: string, value?: InstanceType<typeof MapInput>['$slots']['value']) {
  const rows = ref(initialRows)
  const screen = await renderComponent(() => h(MapInput, {
    modelValue: rows.value,
    separator,
    'onUpdate:modelValue': next => {
      rows.value = next
    },
  }, { value }))
  return { rows, screen }
}

describe('MapInput', () => {
  it('keeps duplicate and incomplete rows, their order and their DOM identity without a form', async () => {
    const { rows, screen } = await renderInput([first, second])
    const keys = screen.getByCss('input[placeholder="Key"]')
    const values = screen.getByCss('input[placeholder="Value"]')
    const secondKey = keys.nth(1).element()

    await keys.nth(1).fill('name')
    await values.first().clear()
    expect(rows.value).toEqual([{ id: 1, key: 'name', value: '' }, { id: 'b', key: 'name', value: 'two' }])
    expect(first.value).toBe('one')
    expect(second.key).toBe('')

    await screen.getByRole('button', { name: 'Remove entry' }).first().click()
    expect(keys.first().element()).toBe(secondKey)
    expect(rows.value).toEqual([{ id: 'b', key: 'name', value: 'two' }])

    rows.value = [first, second]
    await expect.element(keys.nth(1)).toHaveValue('')
    expect(keys.nth(1).element()).toBe(secondKey)
    await expect.element(values.first()).toHaveValue('one')
  })

  it('adds distinct blank rows and moves focus on Add and Enter', async () => {
    const { rows, screen } = await renderInput([])
    await screen.getByRole('button', { name: 'Add entry' }).click()
    const inputs = screen.getByRole('textbox')
    await expect.element(inputs.first()).toHaveFocus()
    await userEvent.type(inputs.nth(1), '{Enter}')
    await expect.element(inputs.nth(2)).toHaveFocus()
    expect(rows.value).toEqual([
      { id: expect.any(String), key: '', value: '' },
      { id: expect.any(String), key: '', value: '' },
    ])
    expect(rows.value[1].id).not.toBe(rows.value[0].id)
  })

  it('disables both inputs and both actions', async () => {
    const screen = await renderComponent(MapInput, { props: { modelValue: [first], disabled: true } })
    await expect.element(screen.getByRole('textbox').first()).toBeDisabled()
    await expect.element(screen.getByRole('textbox').last()).toBeDisabled()
    await expect.element(screen.getByRole('button', { name: 'Add entry' })).toBeDisabled()
    await expect.element(screen.getByRole('button', { name: 'Remove entry' })).toBeDisabled()
  })

  it('renders the separator as text and updates a custom value through the model', async () => {
    const { rows, screen } = await renderInput([first], '<b>:</b>', ({ row, updateValue }) =>
      h('button', { onClick: () => updateValue('two') }, row.value))
    await expect.element(screen.getByText('<b>:</b>')).toBeVisible()
    await screen.getByRole('button', { name: 'one' }).click()
    await expect.element(screen.getByRole('button', { name: 'two' })).toBeVisible()
    expect(rows.value).toEqual([{ ...first, value: 'two' }])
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
