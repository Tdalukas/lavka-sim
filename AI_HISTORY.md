# Как проходила работа с AI

Использовались один диалог с OpenAI Codex и два запроса из него к встроенному генератору OpenAI ImageGen. Здесь собраны относящиеся к разработке фрагменты в хронологическом порядке. Полного экспорта диалога в поставке нет. Исключены личные данные, ссылки на аккаунты, переписка о трудоустройстве, служебные сообщения, команды среды и технические журналы. Многоточием в квадратных скобках отмечено сокращение исходного сообщения.

Кандидат поручил выбор и реализацию кейса AI-агенту. Codex выбрал вариант, спроектировал механику, написал код и тесты, проверил интерфейс и подготовил документацию. Изображения магазина сгенерированы отдельно. Выдержки ниже передают видимые ответы инструмента. Сами программные результаты находятся в репозитории. Ручная проверка кандидатом в эти записи не включена.

## 1. Выбор задания

**Пользователь**

> […] изучи их компанию, выбери задание из ТЗ (1) на твой вкус и выполни его (максимально идеально), потом выдай мне результат […]

**Codex**

> Выбрал кейс № 5 «От ларька до торговой сети». Сделаю игру с отдельными кассами, журналом операций и проверяемым расчётом спроса. Для оформления витрины использую навык генерации изображений. Историю работы с AI подготовлю отдельно, без переписки с работодателями и личных данных.

## 2. Панорамы

Запросы к ImageGen составил Codex. Ответы инструмента — два изображения. Исходные PNG включены в проект.

### Ларёк

> Use case: illustration-story. A single gorgeous pixel art side-scroller background for a cozy original game about running a neighbourhood grocery in a leafy Eastern European small city. Extra-wide 2.45:1 landscape, full bleed flat 2D front elevation viewed straight ahead across a sidewalk. A sunlit summer morning, glowing warm dappled light, sky blue and soft clouds, mint and teal shadows, lush green trees framing both sides, charming pastel midrise apartments receding in the distance, power lines, planters and tiny yellow flowers. At center a very appealing and very legible shop facade, striped tomato red and vanilla cream awning with scalloped edge, a wooden counter, colourful fruit and vegetable crates and bottled drinks, bread. A cheerful dark-haired cashier in green apron stands behind the counter facing us. A small ginger cat sleeping by a crate. Gorgeous deliberate crisp chunky square pixel clusters, 16-bit pixel art with rich art direction and deep plum outlines, readable and full of personality, crafted like a premium indie game. ONE sign on the shop, large clear pixel Cyrillic uppercase letters “ЛАВКА” on dark teal, spelled Л А В К А. No other typography, no UI, no overlays, no borders. Keep roof and ground fully in frame with sky and sidewalk room above and below, clear center foreground paving for customer sprites to be added later. No customers or pedestrians. The shop is a small freestanding warm honey-coloured wooden kiosk with a single big open service window, occupying the central 40% of the width, red bicycle leaning on a tree at left, a bench at right and a glimpse of a river or park. No doors on the front.

[Ответ ImageGen — kiosk.png](public/assets/kiosk.png)

### Магазин

> Use case: illustration-story. A single gorgeous pixel art side-scroller background for a cozy original game about running a neighbourhood grocery in a leafy Eastern European small city. Extra-wide 2.45:1 landscape, full bleed flat 2D front elevation viewed straight ahead across a sidewalk. A sunlit summer morning, glowing warm dappled light, sky blue and soft clouds, mint and teal shadows, lush green trees framing both sides, charming pastel midrise apartments receding in the distance, power lines, planters and tiny yellow flowers. At center a very appealing and very legible shop facade, striped tomato red and vanilla cream awning with scalloped edge, a wooden counter, colourful fruit and vegetable crates and bottled drinks, bread. A cheerful dark-haired cashier in green apron stands behind the counter facing us. A small ginger cat sleeping by a crate. Gorgeous deliberate crisp chunky square pixel clusters, 16-bit pixel art with rich art direction and deep plum outlines, readable and full of personality, crafted like a premium indie game. ONE sign on the shop, large clear pixel Cyrillic uppercase letters “ЛАВКА” on dark teal, spelled Л А В К А. No other typography, no UI, no overlays, no borders. Keep roof and ground fully in frame with sky and sidewalk room above and below, clear center foreground paving for customer sprites to be added later. No customers or pedestrians. The shop is an upgraded substantial wide mint green brick grocery store occupying the central 65% of the width, with large bright glass doors, two display windows full of products, a bakery section, awnings, flower boxes, a parked yellow delivery van at far left.

[Ответ ImageGen — store.png](public/assets/store.png)

## 3. Архитектура и первый прогон

**Codex**

> Для проверки сделаю две версии. Одну можно будет открыть двойным щелчком без установки, вторую — запустить с локальным сервером и SQLite. В обеих будут одинаковые правила игры. Каждую продажу, поставку и выплату можно будет сверить по журналу.

> Первые прогоны показали, что после расширения магазин ещё одну смену принимал столько же покупателей, сколько ларёк. Исправил это. Теперь поток сразу растёт с 12 до 24 человек, а уже выставленный покупателю чек сохраняет старую цену.

Результат этого этапа можно посмотреть в [движке](public/engine.js), [сервере](server.js) и [слое хранения](public/store.js).

## 4. Учёт и адаптация

**Codex**

> В игре уже есть закупки, продажи, изменение цен и автозаказ. Журнал хранит сумму и остаток до и после каждой операции. Добавляю отдельную сверку, которая пересчитывает кассу и склад по записям, чтобы можно было заметить расхождение даже после тысяч продаж.

> Добавил экран спроса. На нём видно, сколько единиц купили и сколько упустили, как изменилась поправка и с какой вероятностью следующий покупатель выберет товар. Сброс затрагивает только выбранную точку и сохраняет проведённые операции.

## 5. Отладка в браузере

**Codex**

> В браузере прошёл обе стадии расширения и промотал ещё 90 дней. Кассы и остатки сошлись по 5 869 записям. Заметил две проблемы — при стабильных продажах поправки спроса слишком часто доходят до потолка, а на телефоне часть сумм в журнале видна только после горизонтальной прокрутки. Исправлю обе и повторю проверку.

Первый прогон включал дополнительную ручную поставку, выплату и порог 4. В первой версии после 90 дней на одной точке пять из восьми поправок оказались равны +60%. В итоговой модели коэффициент памяти снижен с 0,8 до 0,65. Вклад покупки изменён с +5 до +3, потери с −8 до −6. В контрольном сценарии используется стандартный порог 3. На телефоне товар, сумма и касса теперь видны в одной карточке.

## 6. Проверка результата

**Codex**

> Прошли 16 автотестов. В том числе проверил, что две вкладки не могут дважды продать один заказ, а неудачная закупка не меняет кассу. После настройки спроса контрольная партия из 4 500 продаж даёт 5 776 записей. Этот сценарий добавлю в README с точными цифрами для самопроверки.

> Повторил контрольный сценарий в браузере. На 99-й день в двух кассах вместе 258 715 ₽ и на складах 105 единиц товара. Цифры совпали с автотестом. На узком экране журнал теперь показывает сумму и остаток кассы в одной карточке. Собираю исходники, скриншоты и инструкцию для проверки.

[Автотесты](test) · [Снимки браузера](screens) · [Воспроизводимый сценарий](README.md)
