# Задача: Payload CMS плагін для бронювання слотів

**Перед початком роботи обов'язково прочитай і використовуй скіл:**
`.claude/skills/payload/reference/PLUGIN-DEVELOPMENT.md`

Дотримуйся описаних там патернів побудови Payload-плагінів (структура plugin-функції, реєстрація колекцій/endpoints/hooks, конвенції неймінгу, точки розширення конфігу). Якщо щось у цьому завданні суперечить скілу — пріоритет за скілом.

## Загальний опис

Плагін реалізує бронювання вільних тайм-слотів для сайту з кількома ресурсами (спеціалістами/кабінетами). Клієнт заходить на сайт → бачить вільні слоти → тисне на слот → попап з формою (name, email, phone) → заявка потрапляє в адмінку зі статусом `pending` → адмін підтверджує → клієнт отримує email.

Клієнт також може без реєстрації перевірити статус і історію своїх бронювань через тимчасовий код доступу, який обмінюється на довгоживучий токен.

## Колекції

### `Resources`
- `name` (text, required)
- `description` (textarea, optional)
- `active` (checkbox, default true)
- Ліміт кількості документів контролюється тарифом (див. `BookingSettings` нижче) — enforcement через `beforeValidate`/`beforeChange` hook на create, що кидає помилку, якщо `count(Resources) >= maxResources`.

### `Schedules`
- `resource` (relationship → Resources, required, hasMany: false)
- `weeklyHours` (array: `{ day: select(пн-нд), startTime, endTime }`)
- `slotDuration` (number, хвилини)
- `bufferBetweenSlots` (number, хвилини, optional)
- `exceptions` (array: `{ date, type: select('blocked'|'custom-hours'), customHours?: { startTime, endTime } }`)

### `Bookings`
- `resource` (relationship → Resources, required)
- `startTime`, `endTime` (date, required)
- `status` (select: `pending` | `confirmed` | `rejected` | `cancelled` | `expired`, default `pending`)
- `createdBy` (select: `customer` | `admin`, readOnly: true, встановлюється лише сервером — **ніколи не довіряти значенню з клієнтського запиту**)
- `expiresAt` (date, nullable) — заповнюється тільки для `createdBy: 'customer'`
- `customer` (relationship → Customers, required)
- Унікальний **composite індекс** на `(resource, startTime)` — головний захист від подвійного бронювання одного часу (race condition). Обробляти duplicate-key error як 409 "слот вже зайнято".

**Важлива бізнес-логіка створення (в endpoint, не покладатись на access control колекції):**
- Якщо запит іде з публічного booking-endpoint (без авторизованого admin-користувача) → `createdBy: 'customer'`, `status: 'pending'`, розрахувати і записати `expiresAt` (див. Auto-expire нижче).
- Якщо запит іде від авторизованого адміна (ручне додавання клієнта, що подзвонив) → `createdBy: 'admin'`, `status: 'confirmed'` одразу, `expiresAt` не встановлюється, весь ланцюжок email-verification/pending-expiration пропускається.
- Статус і createdBy визначає **сервер за наявністю `req.user`**, а не значення, надіслане в тілі запиту.

### `Customers`
- `email` (email, required, unique)
- `name`, `phone`
- `adminNotes` (textarea) — нотатки видимі лише в адмінці, не в API для клієнта
- `accessTokens` (array, hidden from admin UI): `{ tokenHash, createdAt, expiresAt, lastUsedAt, userAgent }`

### `AccessCodes` (технічна, `admin.hidden: true`)
- `email`, `codeHash`, `expiresAt` (~10 хв), `used` (boolean)

### `BookingSettings` (Global)
- `tier` (select: `free` | `pro` | `enterprise`)
- `maxResources` (number) — `access.update` дозволено лише ролі `super-admin`; для звичайного адміна сайту поле read-only
- `pendingExpiration`: `{ enabled: boolean, hours: number, respectBusinessHours: boolean }`

## Auto-expire pending-бронювань

Конфігурується через plugin config (дефолти можна override-ити в `BookingSettings` Global, якщо потрібно керувати з адмінки без редеплою):

```ts
bookingPlugin({
  pendingExpiration: {
    enabled: true,
    hours: 4,
    respectBusinessHours: true, // якщо false — просто createdAt + hours
  },
})
```

При `respectBusinessHours: true`: `expiresAt` рахується не як `createdAt + hours` по wall-clock, а шляхом **проходження вперед по `weeklyHours` ресурсу** (з урахуванням `exceptions`/blocked-днів), накопичуючи робочі години, поки не набереться потрібна кількість. Приклад: заявка створена в п'ятницю о 23:00 при розкладі Пн–Пт 9–18 і `hours: 4` → лічильник стартує з понеділка 9:00, `expiresAt` = понеділок 13:00.

Реалізувати як чисту функцію `calculateExpiresAt(createdAt, hours, schedule, respectBusinessHours): Date`, покриту юніт-тестами на межові випадки (створення в неробочий час, посеред exceptions-періоду, на межі робочого дня).

Прострочені `pending` переводяться в `expired` через Payload Jobs Queue (`payload-jobs`) — таск, що періодично шукає `status: 'pending' AND expiresAt < now()` і оновлює статус, звільняючи слот (унікальний індекс дозволяє новий booking на той самий час, бо перевірка зайнятості слоту не враховує `expired`/`cancelled`/`rejected`).

## Клієнтський API (endpoints)

- `GET /booking/available-slots?resource=&date=` — генерує кандидат-слоти з `Schedules` мінус зайняті `Bookings` (status: pending/confirmed).
- `POST /booking` — створення брони (публічний, `createdBy: 'customer'`, `status: 'pending'`). Повторна перевірка доступності на сервері перед створенням, не довіряти фронту.
- `POST /booking/request-access { email }` — генерує код (і опційно magic-link), шле на email через Payload email adapter.
- `POST /booking/verify-access { email, code }` — перевіряє код, видає довгоживучий `refreshToken` (~90 днів), зберігає хеш у `Customers.accessTokens[]`.
- `GET /booking/my-bookings` — `Authorization: Bearer <refreshToken>`, шукає по хешу токена в `accessTokens`, перевіряє `expiresAt`, повертає брони клієнта.
- `POST /booking/logout` — видаляє конкретний токен з масиву (по його хешу), не чіпаючи інші пристрої.

Токени зберігати виключно як хеш (не plaintext), аналогічно паролям.

## Admin UI

Реалізувати через `admin.components` конфіг плагіна (custom views/Nav/beforeDashboard) — дотримуватись підходу зі скіла `PLUGIN-DEVELOPMENT.md`.

- **Bookings** — стандартний list-view колекції з `defaultColumns` і кольоровим маркуванням статусу.
- **Free Slots (custom view)** — вибір ресурсу + дати, сітка слотів (вільний/зайнятий), для вільного слоту — кнопка, що відкриває ту саму попап-форму, але створює бронь з `createdBy: 'admin'`, `status: 'confirmed'` одразу.
- **Customers** — list-view колекції `Customers` зі стандартним сортуванням по колонках (Payload підтримує з коробки) + поле `adminNotes`.
- **Settings (custom view)** — редагування `BookingSettings` Global (tier/maxResources read-only для не-super-admin, pendingExpiration config).
- **Gear icon** — компонент в `Nav`/`beforeDashboard`, лінк на сторінку Settings.

## Клієнтський UI-пакет (окрема entry-point, не для admin-панелі)

```
payload-booking-plugin/client
  BookingWidget.tsx    // resource picker (якщо ресурсів кілька) → календар → сітка слотів → попап-форма
  CustomerPortal.tsx   // email → код/magic-link → таблиця історії бронювань зі статусами
```

## Структура репозиторію (орієнтовна, узгодити зі скілом)

```
src/
  index.ts                    // сама plugin-функція
  collections/
    Resources.ts
    Schedules.ts
    Bookings.ts
    Customers.ts
    AccessCodes.ts
  globals/
    BookingSettings.ts
  endpoints/
    availableSlots.ts
    createBooking.ts
    requestAccess.ts
    verifyAccess.ts
    myBookings.ts
    logout.ts
  hooks/
    enforceResourceLimit.ts
    calculateExpiresAt.ts
    afterBookingStatusChange.ts   // email notifications
  jobs/
    expirePendingBookings.ts
  admin/
    views/
      FreeSlots.tsx
      Settings.tsx
    components/
      GearNavLink.tsx
  client/
    BookingWidget.tsx
    CustomerPortal.tsx
    hooks/useAvailableSlots.ts
```

## Порядок виконання

1. Прочитати `.claude/skills/payload/reference/PLUGIN-DEVELOPMENT.md`.
2. Накидати TypeScript-типи/схеми всіх колекцій і Global (спільний контракт перед логікою).
3. `Resources` + tier-enforcement hook.
4. `Schedules` + утиліта генерації вільних слотів (`generateAvailableSlots`).
5. `Bookings` + унікальний індекс + endpoint створення з правильним визначенням `createdBy`/`status` за `req.user`.
6. `calculateExpiresAt` (з юніт-тестами) + jobs queue для авто-expire.
7. `Customers` + `AccessCodes` + флоу request-access/verify-access/refreshToken.
8. Admin custom views (Free Slots, Settings, gear icon).
9. Клієнтські компоненти (`BookingWidget`, `CustomerPortal`).
10. Email-нотифікації (`afterBookingStatusChange` hook).

Питай, якщо якийсь момент неоднозначний, замість того щоб здогадуватись — особливо навколо access control і меж плагінового конфігу vs `BookingSettings` Global.
