# Исследование интерфейсов карты

Дата проверки: 2026-12-04. Область: инструменты карты, разметка, контекст объекта, панели, сенсорный ввод, камера и общий экран.

## Метод и границы

Разобраны выбранные модули 25 проектов: 23 с open-source лицензиями, tldraw с собственной лицензией и simple-vtt без найденной корневой лицензии. Это целевой разбор исходников, а не полный аудит всех функций, не испытание каждого продукта на телефоне и не сравнительное исследование с участием пользователей. Для каждого зафиксированы commit и файлы; ссылки ниже закреплены на commit. Исходный код доноров в приложение не копировался. Новых UI/canvas зависимостей не добавлено.

Клоны, лицензии и извлечённые модули сохранены локально в output/source-audit и output/research-*. Архивы не входят в поставку приложения.

## Виртуальные столы и редакторы: проверенные исходники

### Ogres

Лицензия: AGPL-3.0. Commit: `d51350c318d8b9c68fa83b411142116d7da93637`.

[src/main/ogres/app/component/toolbar.cljs](https://github.com/samcf/ogres/blob/d51350c318d8b9c68fa83b411142116d7da93637/src/main/ogres/app/component/toolbar.cljs), [src/main/ogres/app/component/layout.cljs](https://github.com/samcf/ogres/blob/d51350c318d8b9c68fa83b411142116d7da93637/src/main/ogres/app/component/layout.cljs), [src/main/ogres/app/component/scene_context_menu.cljs](https://github.com/samcf/ogres/blob/d51350c318d8b9c68fa83b411142116d7da93637/src/main/ogres/app/component/scene_context_menu.cljs).

Реестр действий, ролевые инструменты, aria-pressed, контекст объекта. Код не переносится.

### Dungeon Revealer

Лицензия: ISC. Commit: `2fab4fdb19d3c3a8865f96c5172805325ab8bb7c`.

[src/player-area.tsx](https://github.com/dungeon-revealer/dungeon-revealer/blob/2fab4fdb19d3c3a8865f96c5172805325ab8bb7c/src/player-area.tsx), [src/dm-area/dm-map.tsx](https://github.com/dungeon-revealer/dungeon-revealer/blob/2fab4fdb19d3c3a8865f96c5172805325ab8bb7c/src/dm-area/dm-map.tsx).

activeToolId и Stop Sharing: выбор инструмента и показ карты — отдельные состояния. Свободно таскаемые окна не переносим на телефон.

### Excalidraw

Лицензия: MIT. Commit: `6515c7d22aae3a65a3d2906e35896a0e7ad61672`.

[packages/excalidraw/components/MobileMenu.tsx](https://github.com/excalidraw/excalidraw/blob/6515c7d22aae3a65a3d2906e35896a0e7ad61672/packages/excalidraw/components/MobileMenu.tsx), [packages/excalidraw/components/LayerUI.tsx](https://github.com/excalidraw/excalidraw/blob/6515c7d22aae3a65a3d2906e35896a0e7ad61672/packages/excalidraw/components/LayerUI.tsx).

MobileMenu отдельно компонует инструменты, действия объекта, боковые панели и возврат к содержимому. Доступность инструментов зависит от viewMode, а не от открытого окна.

### planarally

Лицензия: MIT. Commit: `8fdf8f6d8a300325193a94f53aea4ab911e97b21`.

[client/src/game/ui/menu/MenuBar.vue](https://github.com/Kruptein/PlanarAlly/blob/8fdf8f6d8a300325193a94f53aea4ab911e97b21/client/src/game/ui/menu/MenuBar.vue), [client/src/game/ui/menu/Characters.vue](https://github.com/Kruptein/PlanarAlly/blob/8fdf8f6d8a300325193a94f53aea4ab911e97b21/client/src/game/ui/menu/Characters.vue).

Ролевые действия персонажа и переход камеры к нему; постоянный широкий accordion не подходит маленькому экрану.

### simple-vtt

Лицензия: Лицензия в корне не найдена. Commit: `8426602086ffb6a43a850393786cd419103de6d7`.

[src/client/canvas.ts](https://github.com/TomBen-org/simple-vtt/blob/8426602086ffb6a43a850393786cd419103de6d7/src/client/canvas.ts), [src/client/drawing.ts](https://github.com/TomBen-org/simple-vtt/blob/8426602086ffb6a43a850393786cd419103de6d7/src/client/drawing.ts).

Отдельные расчёты portrait/landscape и состояния штриха. Не переносим жёсткие отступы 70 px и не заимствуем код без лицензии.

### mappadux

Лицензия: MIT. Commit: `3ef1b69599bac09c6f084585eb2a9dc2b0b9932b`.

[src/gm/FxPopover.ts](https://github.com/FrunkQ/dynamic-map-renderer-v2/blob/3ef1b69599bac09c6f084585eb2a9dc2b0b9932b/src/gm/FxPopover.ts), [src/gm/MotdDialog.ts](https://github.com/FrunkQ/dynamic-map-renderer-v2/blob/3ef1b69599bac09c6f084585eb2a9dc2b0b9932b/src/gm/MotdDialog.ts).

Popover привязан к кнопке, Escape и aria-expanded; информационный диалог отделён от рабочих настроек.

### cozyvtt

Лицензия: AGPL-3.0. Commit: `d7b34c553dc237bd354887da08938d4f0260b2a4`.

[frontend/src/utils/gmTokenMenu.ts](https://github.com/CheekyChinchilla/CozyVTT/blob/d7b34c553dc237bd354887da08938d4f0260b2a4/frontend/src/utils/gmTokenMenu.ts), [frontend/src/components/ui/menu.ts](https://github.com/CheekyChinchilla/CozyVTT/blob/d7b34c553dc237bd354887da08938d4f0260b2a4/frontend/src/components/ui/menu.ts).

Единая декларация прав GM устраняет расхождение команд между меню и списком; один набор действий имеет desktop/mobile представления. Только концепция, код не переносится.

### leaflet

Лицензия: BSD-2-Clause. Commit: `e62cd1ecdca3db112ed52fb129e158ec5bd33be6`.

[src/dom/Draggable.js](https://github.com/Leaflet/Leaflet/blob/e62cd1ecdca3db112ed52fb129e158ec5bd33be6/src/dom/Draggable.js).

Draggable различает клик и начало drag порогом смещения; касание не должно сразу двигать объект.

### geoman

Лицензия: MIT. Commit: `e8345155286e64ca3deb3f4b047f064a6e875cab`.

[src/js/Toolbar/L.Controls.ts](https://github.com/geoman-io/leaflet-geoman/blob/e8345155286e64ca3deb3f4b047f064a6e875cab/src/js/Toolbar/L.Controls.ts), [src/js/Toolbar/L.PM.Toolbar.ts](https://github.com/geoman-io/leaflet-geoman/blob/e8345155286e64ca3deb3f4b047f064a6e875cab/src/js/Toolbar/L.PM.Toolbar.ts).

Панель разделяет инструменты draw/edit/options; активность инструмента и переключение других кнопок описаны явно.

### maplibre

Лицензия: BSD-3-Clause. Commit: `5664da207beb111cc55be830206f2852e43c80ea`.

[src/ui/camera.ts](https://github.com/maplibre/maplibre-gl-js/blob/5664da207beb111cc55be830206f2852e43c80ea/src/ui/camera.ts), [src/camera/camera_math.ts](https://github.com/maplibre/maplibre-gl-js/blob/5664da207beb111cc55be830206f2852e43c80ea/src/camera/camera_math.ts).

Камера отделена от проекции и учитывает padding; экранные элементы и координаты мира должны иметь разные единицы.

### tldraw

Лицензия: Собственная tldraw license; не считаем open source. Commit: `3e7a4c47af1478a0289e5ea8fd4672ba22d5cceb`.

[packages/tldraw/src/lib/ui/components/Toolbar/DefaultToolbar.tsx](https://github.com/tldraw/tldraw/blob/3e7a4c47af1478a0289e5ea8fd4672ba22d5cceb/packages/tldraw/src/lib/ui/components/Toolbar/DefaultToolbar.tsx), [packages/tldraw/src/lib/ui/components/StylePanel/DefaultStylePanel.tsx](https://github.com/tldraw/tldraw/blob/3e7a4c47af1478a0289e5ea8fd4672ba22d5cceb/packages/tldraw/src/lib/ui/components/StylePanel/DefaultStylePanel.tsx).

Toolbar имеет orientation и overflow, показывает последний активный дополнительный инструмент; StylePanel не пропускает ввод в canvas. Заимствуем принцип, не SDK/код.

### perfect-freehand

Лицензия: MIT. Commit: `176e00f2399f4969e1b0965c5921d96a3e50ce9f`.

[packages/perfect-freehand/src/getStrokePoints.ts](https://github.com/steveruizok/perfect-freehand/blob/176e00f2399f4969e1b0965c5921d96a3e50ce9f/packages/perfect-freehand/src/getStrokePoints.ts).

Преобразование точек штриха и симуляция давления отделены от UI. Возможный следующий шаг для карандаша, сейчас не добавляем зависимость.

### konva

Лицензия: MIT. Commit: `41a62c89bee4ba421aee80fc6be729c24d092d43`.

[src/PointerEvents.ts](https://github.com/konvajs/konva/blob/41a62c89bee4ba421aee80fc6be729c24d092d43/src/PointerEvents.ts).

Захват pointer привязан к pointerId и Stage. Используем уже выбранный движок, а не второй canvas runtime.

### pixijs

Лицензия: MIT. Commit: `5e6694b9b23ba16d0449d3a7a2ff053d8ed9aaa5`.

[src/events/FederatedPointerEvent.ts](https://github.com/pixijs/pixijs/blob/5e6694b9b23ba16d0449d3a7a2ff053d8ed9aaa5/src/events/FederatedPointerEvent.ts).

FederatedPointerEvent различает mouse/touch/pen и давление. Ориентироваться на ввод, а не только на ширину экрана; менять движок не требуется.

### fabric

Лицензия: MIT. Commit: `fa7d6677ab2be987105e34bc3a4d3221ac9a8023`.

[packages/core/src/canvas/SelectableCanvas.ts](https://github.com/fabricjs/fabric.js/blob/fa7d6677ab2be987105e34bc3a4d3221ac9a8023/packages/core/src/canvas/SelectableCanvas.ts).

Явно разделены getViewportPoint и getScenePoint; размеры текста/кнопок на экране не должны уменьшаться вместе с миром.

### paper

Лицензия: MIT. Commit: `0d1446a1bb040e3c87533b28bcc384d87663587b`.

[src/tool/Tool.js](https://github.com/paperjs/paper.js/blob/0d1446a1bb040e3c87533b28bcc384d87663587b/src/tool/Tool.js).

Tool отдельно задаёт события и минимальную дистанцию штриха; точность рисования не должна зависеть от частоты событий мыши.

### radix

Лицензия: MIT. Commit: `eb3a2b7091293e27df8f9ba906632d8daa3d81a3`.

[packages/react/dialog/src/dialog.tsx](https://github.com/radix-ui/primitives/blob/eb3a2b7091293e27df8f9ba906632d8daa3d81a3/packages/react/dialog/src/dialog.tsx).

Modal и non-modal различаются trapFocus и блокировкой внешних кликов. Немодальная панель не должна красть фокус после действия на карте.

### floating-ui

Лицензия: MIT. Commit: `c3042f1f37d96dfadff1d8894daa31e120d89ed4`.

[packages/core/src/middleware/flip.ts](https://github.com/floating-ui/floating-ui/blob/c3042f1f37d96dfadff1d8894daa31e120d89ed4/packages/core/src/middleware/flip.ts), [packages/core/src/middleware/shift.ts](https://github.com/floating-ui/floating-ui/blob/c3042f1f37d96dfadff1d8894daa31e120d89ed4/packages/core/src/middleware/shift.ts).

flip выбирает другую сторону, shift возвращает поверхность в доступную область. У нас единый расчёт границ вместо отдельных CSS исправлений каждой формы.

### vaul

Лицензия: MIT. Commit: `3e97aac6a38e4481bade71d7233ed6002e80f9b0`.

[src/index.tsx](https://github.com/emilkowalski/vaul/blob/3e97aac6a38e4481bade71d7233ed6002e80f9b0/src/index.tsx).

Отдельная обработка visualViewport и экранной клавиатуры; перетаскивание drawer конфликтует с прокруткой. Не добавляем свайп-закрытие несохранённой формы.

### react-aria

Лицензия: Apache-2.0. Commit: `31ed275a14724d0db4b26f4ff4b5c135c9a3d9af`.

[packages/react-aria/src/dialog/useDialog.ts](https://github.com/adobe/react-spectrum/blob/31ed275a14724d0db4b26f4ff4b5c135c9a3d9af/packages/react-aria/src/dialog/useDialog.ts), [packages/react-aria/src/overlays/useOverlayPosition.ts](https://github.com/adobe/react-spectrum/blob/31ed275a14724d0db4b26f4ff4b5c135c9a3d9af/packages/react-aria/src/overlays/useOverlayPosition.ts).

Начальный фокус, доступное название, visualViewport, maxHeight и flip решаются на уровне примитива. iOS VoiceOver требует отдельного теста на устройстве.

### ark

Лицензия: MIT. Commit: `02fe0ac4e8dcc2c7b95d1d447caea5ef0ef81fba`.

[packages/react/src/components/dialog/dialog-root.tsx](https://github.com/chakra-ui/ark/blob/02fe0ac4e8dcc2c7b95d1d447caea5ef0ef81fba/packages/react/src/components/dialog/dialog-root.tsx), [packages/react/src/components/popover/popover-root.tsx](https://github.com/chakra-ui/ark/blob/02fe0ac4e8dcc2c7b95d1d447caea5ef0ef81fba/packages/react/src/components/popover/popover-root.tsx).

Контролируемое состояние компонента и Presence разделены; анимация скрытия не должна менять логическое состояние редактора.

### mantine

Лицензия: MIT. Commit: `49e2bcbfe10f2b231370cd7761d7e777dcca5f16`.

[packages/@mantine/core/src/components/Menu/Menu.tsx](https://github.com/mantinedev/mantine/blob/49e2bcbfe10f2b231370cd7761d7e777dcca5f16/packages/@mantine/core/src/components/Menu/Menu.tsx).

Menu хранит opened отдельно от trigger, поддерживает возврат фокуса и per-item закрытие. Hover-only menu непригодно для телефона.

### headlessui

Лицензия: MIT. Commit: `eea57cf46fd6767ed1059012f7073b88eb159fba`.

[packages/@headlessui-react/src/components/dialog/dialog.tsx](https://github.com/tailwindlabs/headlessui/blob/eea57cf46fd6767ed1059012f7073b88eb159fba/packages/@headlessui-react/src/components/dialog/dialog.tsx).

Dialog обрабатывает верхний слой, Escape, inert и FocusTrap; это модель подтверждения, а не модель режима рисования.

### use-gesture

Лицензия: MIT. Commit: `c779631aa05959638dee81b9a25fb1299a7467f6`.

[packages/core/src/engines/PinchEngine.ts](https://github.com/pmndrs/use-gesture/blob/c779631aa05959638dee81b9a25fb1299a7467f6/packages/core/src/engines/PinchEngine.ts).

Pinch хранит несколько pointer и отмену жеста; переход на два пальца должен отменять незавершённый одно-пальцевый ввод.

### dnd-kit

Лицензия: MIT. Commit: `ccaf3d583903a5d0b68616310a24aec891ee0d69`.

[packages/dom/src/core/sensors/pointer/PointerSensor.ts](https://github.com/clauderic/dnd-kit/blob/ccaf3d583903a5d0b68616310a24aec891ee0d69/packages/dom/src/core/sensors/pointer/PointerSensor.ts).

PointerSensor имеет activation constraints, pointercancel и capture; ввод в текстовое поле не должен запускать drag.

## Форумы и отчёты пользователей

Это отдельные сообщения пользователей, а не доказательство распространённости проблемы и не утверждение о текущем состоянии чужого продукта.

| Источник | Наблюдение | Следствие для Рядом |
|---|---|---|
| [Owlbear: player panel на телефоне](https://www.reddit.com/r/OwlbearRodeo/comments/1m6mrn5/) | Список закрывает карту, способ сворачивания неочевиден; автор нашёл его после ответа | Убрать постоянный список, сделать закрытие видимой кнопкой |
| [Owlbear: пропала панель](https://www.reddit.com/r/OwlbearRodeo/comments/15zmsxu/) | После смены UI человек не нашёл токены | Оставить подписанные основные входы и одно место для каждого действия |
| [Owlbear: карта на ТВ](https://www.reddit.com/r/OwlbearRodeo/comments/12k8zwh/) | На общем экране инструменты мешают карте | Отдельная роль «Экран», никаких инструментов и списков |
| [Excalidraw: Touch Device Support](https://github.com/excalidraw/excalidraw/issues/9705) | Сводный issue по контекстному меню, размерам панелей и операциям без аппаратной клавиатуры | Видимые Отмена/Готово; отдельная проверка portrait, landscape и keyboard |

## Статьи и документация

- [Owlbear Rodeo 2.2, 14.02.2024](https://blog.owlbear.rodeo/owlbear-rodeo-2-2-release-notes/): объединение управления ассетами; мобильный dock сокращён с трёх состояний до двух. Для нас полезно сокращение числа переходов, не буквальное копирование dock.
- [Vaul: Inputs](https://docs.vaul.emilkowal.ski/inputs): клавиатура меняет доступную область drawer. Наш редактор измеряет visualViewport, не только CSS vh.
- [MDN: VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport): область, реально видимая пользователю, отличается от layout viewport при клавиатуре и масштабировании.
- [Floating UI: flip](https://floating-ui.com/docs/flip) и [shift](https://floating-ui.com/docs/shift): смена стороны и ограничение границ — разные операции, обе нужны возле края карты.
- [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog): modal/non-modal должны иметь разное поведение фокуса.
- [WAI-ARIA Modal Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/): модальное подтверждение требует фокуса внутри, Escape, доступного названия и понятного закрытия. Рабочая панель на карте не должна притворяться модальной.

## Решения, внесённые в эту версию

| Сценарий | Решение | Реализация |
|---|---|---|
| Рисовать и одновременно видеть карту | Разметка — режим, закрывает обычные инструменты; Готово, Отменить, один активный инструмент | App.tsx, surfaces.css |
| Телефон / горизонтальный экран | В портрете инструменты снизу; в ландшафте справа; низкий landscape — две колонки | surfaces.css; геометрия проверена на 15 viewport |
| Настройка объекта | Единый Surface: фиксированные заголовок и завершение, отдельный scroll полей | Surface.tsx, components.tsx |
| Панель возле края | Измерение размера, смена стороны, ограничение областью экрана | surfaceLayout.ts, surfaces.test.ts |
| Клавиатура | visualViewport resize/scroll, отсутствие принудительного autofocus на поле | Surface.tsx; реальная iOS/Android клавиатура ещё требует проверки |
| Несохранённые поля | Кнопка закрытия и Escape используют одну защиту | components.tsx и App.tsx |
| Подготовка следующей карты | Не меняет показ; мастер явно выбирает Показать / Остановить | display.select, display.stop, screen-only snapshot и image permissions |
| Читаемость токена | Инициал пропорционален диаметру токена при любом масштабе карты; полный текст по нажатию | shapes.tsx |

## Что намеренно не переносим

Многооконный desktop, постоянные длинные списки поверх карты, hover-only действия, обязательный правый клик, смену всей canvas-библиотеки, автоматический показ выбранной мастером локации и интерфейс мастера на общем экране. Не копируем чужие сетки, инициативу и боевые системы: их нет в текущем утверждённом объёме интерфейса.

Оставшаяся работа по новому основному ТЗ перечислена в spec-review.md. Наличие исследования не означает, что весь новый серверный сценарий уже реализован.

Углублённый разбор конкретных алгоритмов overlay, lifecycle, focus и привязки к токену: [context-panels.md](context-panels.md).
