# Проверка и выпуск Пульса

Основная ветка разработки — [ai-product-analyst-agent/main](https://github.com/k1b35/ai-product-analyst-agent). Публичный интерфейс и его сервер развёрнуты отдельно. Коммит в основной репозиторий сам по себе не меняет действующие сайты.

## Проверка из корня проекта

Установите Python 3.11 или 3.13, Node.js 22 и Git. Активируйте виртуальное окружение Python. Команды сборки сервера используют Bash (в Windows подойдёт Git Bash).

```sh
python -m pip install -r requirements.txt
python -m pytest -q
npm --prefix web ci
npm --prefix web run build
npm --prefix web test
npm --prefix public-app/web ci
npm --prefix public-app/web run build
npm --prefix public-app/web test
npm --prefix backend test
npm --prefix backend run build
npm --prefix backend run validate
```

Локальная сборка хранится в `web/dist`, публичная — в `public-app/assets`. После изменения интерфейса включите соответствующую сборку в коммит. CI проверяет оба интерфейса и сервер без платных запросов к Qwen.

## Обновление учебных данных

`python -m synth.export_public --output public-app` создаёт временный синтетический мир с фиксированными датой и seed и заменяет три JSON-файла с агрегатами. Для предварительного сравнения укажите пустую папку за пределами репозитория. Личные отчёты и рабочая база в публикацию не входят. Проверьте изменения данных и повторите тесты публичного интерфейса.

## GitHub Pages

Чтобы сохранить старые ссылки и QR-коды, [pulse-analytics-demo](https://github.com/k1b35/pulse-analytics-demo) служит копией каталога `public-app`. После проверки и отправки изменений в основную ветку выполните из корня чистой ветки main:

```sh
git subtree push --prefix=public-app https://github.com/k1b35/pulse-analytics-demo.git main
```

При расхождении истории сначала перенесите изменения из копии через `git subtree pull --prefix=public-app https://github.com/k1b35/pulse-analytics-demo.git main`. Не перезаписывайте удалённую историю принудительно. После публикации проверьте [чат](https://k1b35.github.io/pulse-analytics-demo/#chat).

## Сервер Qwen

Исходный код находится в `backend/worker/index.js`. В существующем проекте Sites обновляйте файлы из `backend`, сохраняя идентификатор проекта в его манифесте, привязку R2 `BUCKET` и серверные секреты. Манифест в GitHub содержит только параметры сборки и хранилища. Сначала запустите тесты, сборку и проверку, затем опубликуйте версию через Sites. Адрес сервера задаётся в `public-app/web/guest.js` и политике CSP в `public-app/index.html`.

- `NEURALDEEP_API_KEY` задаётся только в секретах сервера для общего доступа.
- `FAMILY_SHA256` содержит SHA-256 случайного семейного кода в шестнадцатеричной записи. Исходный код приглашения и QR остаются у владельца.
- `POST /api/public` и `POST /api/chat` используют разные счётчики по 30 обращений в сутки по Москве. Второй маршрут проверяет приглашение. Расход баланса NeuralDeep общий. Любой посетитель может исчерпать публичный лимит.
- При смене домена проверьте разрешённый Origin, адрес сервера и CSP. Не публикуйте локальный FastAPI, базу или содержимое `.env` через GitHub Pages.

