import type { DefaultTypedEditorState } from '@payloadcms/richtext-lexical'

import RichText from '@/components/RichText'

const leadCopy = {
  uk: {
    label: 'Наступний крок',
    accent: "30 хв, без зобов'язань.",
    note: 'Ваші контакти — тільки щоб відповісти на цей запит. Без розсилок і третіх сторін.',
    placeholders: {
      name: 'Іван Петренко',
      business: 'Автомайстерня, барбершоп, клініка…',
      phone: '+380 50 000 0000',
      telegram: '@username',
      message: 'Кількість зон, спеціалістів, інтеграції, дедлайни…',
    },
  },
  en: {
    label: 'Next step',
    accent: '30 minutes, no commitment.',
    note: 'We use your details only to reply to this request. No newsletters, no third parties.',
    placeholders: {
      name: 'John Smith',
      business: 'Auto repair, barbershop, clinic…',
      phone: '+1 555 0100',
      telegram: '@username',
      message: 'Number of zones, specialists, integrations, deadlines…',
    },
  },
}

export function getLeadCopy(language?: keyof typeof leadCopy) {
  return leadCopy[language ?? 'en']
}

export function LeadIntro({
  content, copy,
}: {
  content: DefaultTypedEditorState
  copy: ReturnType<typeof getLeadCopy>
}) {
  const [heading, description, ...benefits] = content.root.children
  const firstChild = heading?.type === 'heading' && heading.tag === 'h2' &&
    heading.children.length === 1 ? heading.children[0] : null
  const title = firstChild?.type === 'text' && !firstChild.format ? firstChild.text : ''
  // The source import stored the emphasized heading and the benefits as plain text.
  const importedIntro = title.endsWith(` ${copy.accent}`) &&
    description?.type === 'paragraph' && benefits.length === 3 &&
    benefits.every(({ type }) => type === 'paragraph')

  const asRichText = (children: typeof content.root.children) => ({
    ...content, root: { ...content.root, children },
  })

  return (
    <div data-form-intro>
      <p data-lead-label>{copy.label}</p>
      {importedIntro ? (
        <>
          <h2>{title.slice(0, -copy.accent.length).trimEnd()} <em>{copy.accent}</em></h2>
          <RichText data={asRichText([description])} enableGutter={false} enableProse={false} data-lead-description />
          <ul data-lead-benefits role="list">
            {benefits.map((benefit, index) => (
              <li key={index}>
                <RichText data={asRichText([benefit])} enableGutter={false} enableProse={false} />
              </li>
            ))}
          </ul>
        </>
      ) : <RichText data={content} enableGutter={false} />}
    </div>
  )
}
