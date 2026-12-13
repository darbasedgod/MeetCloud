MeetCloud | Электронные досье мероприятий

Запуск на Windows
1. Если проект в архиве, извлеките всю папку MeetCloud.
2. Запустите start.bat. Браузер откроет http://127.0.0.1:8765.
   Пока работаете с сайтом, оставьте окно сервера открытым.
   Для остановки нажмите Ctrl+C в этом окне.
3. Нажмите «Войти» → «Создать аккаунт». Первый аккаунт получает права
   администратора. Пароль должен содержать от 8 до 128 символов.
   На другом компьютере для запуска потребуется Python 3.10+ с командой python.
   Внешние библиотеки не требуются. Команда запуска вручную — python server.py

Как показать проект
• В каталоге есть девять вымышленных примеров. Найдите «Джаз» или выберите
  город. Нажмите на мероприятие, чтобы открыть его досье.
• Через «Создать мероприятие» заполните основные поля. Можно прикрепить
  до шести фотографий в формате JPEG, WebP или PNG до 15 МБ каждая.
  Браузер сохранит уменьшенные копии в JPEG. Первое фото станет обложкой.
• В разделе «Мои мероприятия» откройте свою запись, чтобы изменить её
  или удалить. Закладки сохраняются отдельно для каждого пользователя.
• Нажмите на аватар для изменения имени или выхода из аккаунта.
• В разделе «Управление» администратор может редактировать и удалять
  все записи, назначать других администраторов и снимать их права.
  Все гости видят каталог, описания и фотографии.

Показ с телефона
Сначала создайте администратора на компьютере. Остановите обычный запуск.
В доверенной домашней сети запустите start-wifi.bat. Если адресов несколько,
выберите IPv4-адрес адаптера Wi-Fi (его показывает команда ipconfig).
Введите адрес из окна сервера в браузере телефона в той же сети Wi-Fi.
Для этого требуется доступ к порту 8765 с телефона. В этом режиме другие
устройства сети также могут открыть каталог. Учебная версия использует
HTTP без шифрования. Для демонстрации используйте тестовые данные.

Хранение данных
База meetcloud.db создаётся при первом запуске в папке проекта. В ней
находятся учётные записи, мероприятия, фотографии и избранное. Для резервной
копии остановите сервер и скопируйте этот файл. Для передачи пустого проекта
используйте исходный ZIP-архив без личной базы данных.

Демонстрационные обложки
Файлы covers/1.jpg — covers/9.jpg получены из одного листа встроенным
ImageGen. Исходный запрос приведён ниже.

A single photographic sprite sheet for a website, 2048x1152 landscape, exact uniform 3 columns by 3 rows grid of NINE equal wide photographs with absolutely zero gaps or borders. Each cell 16:9. No text, no typography or graphics anywhere. Real candid editorial event photography, punchy colors, high quality, charismatic dramatic lighting, modern. Top row left: wide shot of audience silhouettes at tech summit with a speaker onstage in front of huge ultrawide screen with electric blue and purple abstract flowing particle waves. Top center: closeup crowd with hands raised at sunset outdoor live music festival, dreamy golden apricot sky, glowing spotlights stage and haze. Top right: airy modern sunlit white walled industrial art gallery, huge colorful geometric modern abstract paintings, several visitors seen from back. Middle left: close group of runners in bright running jerseys running on sunny city street, green trees. Middle center: cozy close-up of potter's hands shaping terracotta clay on pottery wheel. Middle right: jazz saxophonist in silhouette in teal blue stage lighting, polished golden brass. Bottom left: coffee and croissants on a brunch table with flowers. Bottom center: young adults with laptops working together in a sunlit modern loft. Bottom right: darkened theater, spotlight on rich crimson red velvet curtains and rows of red seats. Edge to edge. Every photograph fills exactly one ninth of sheet.
