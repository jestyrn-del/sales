"""Production build smoke tests. Requires Python Playwright and Chromium."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def visit(path):
    page.goto(base + path)
    page.wait_for_selector("main h1, main .empty")


def button(name):
    return page.get_by_role("button", name=name, exact=True).first


def click(name):
    button(name).click()


def text(content):
    page.get_by_text(content, exact=False).first.wait_for()


def check_width():
    overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
    assert overflow <= 1, (page.url, page.viewport_size, overflow)


def purchase():
    visit("/")
    page.locator(".search input").fill("PLA-BLACK-1KG")
    page.locator(".suggest a").first.click()
    text("Пластик PLA 1,75 мм, 1 кг, чёрный")
    click("Увеличить")
    click("В корзину")
    page.locator(".quick .nav5").click()
    text("1 900 ₽")
    check_width()
    click("К оформлению")
    check_width()
    click("Подтвердить заказ")
    text("В сборке")
    page.reload()
    page.locator(".summary .primary").click()
    page.locator("dialog .primary").click()
    text("Оплачено")
    visit("/ops/orders")
    click("Отметить готовность")
    click("Выдать заказ")
    text("На этой точке выдано")
    visit("/ops/report")
    text("1 900 ₽")
    visit("/ops/stock")
    row = page.locator("tbody tr").filter(has_text="PLA-BLACK-1KG").first
    assert row.locator("td").all_text_contents()[1:4] == ["8", "0", "8"]


def complex_order():
    visit("/item/WIRE")
    field = page.locator(".quantity input")
    field.fill("2,55")
    text("Шаг — 0,1 м")
    field.fill("2,5")
    text("300 ₽")
    click("В корзину")
    visit("/item/M6")
    page.locator(".quantity input").fill("4000")
    click("В корзину")
    visit("/cart")
    text("посетить 3 склада")
    check_width()
    click("К оформлению")
    assert button("Подтвердить заказ").is_disabled()
    page.get_by_role("checkbox").check()
    click("Подтвердить заказ")
    text("В сборке")
    assert page.locator(".orderRow").count() == 4


def staff():
    visit("/ops/catalog")
    click("Добавить товар")
    dialog = page.locator("dialog")
    for field, value in dict(name="Крепление", brand="Тест", sku="FIX-1",
                             price="950", volume="1", categories="Крепёж, Детали").items():
        dialog.locator(f'[name="{field}"]').fill(value)
    dialog.locator(".primary").click()
    visit("/ops/stock")
    page.locator("tr").filter(has_text="FIX-1").get_by_role("button").click()
    for field, value in dict(qty="10", reason="T-1", cell="B3", cost="300").items():
        dialog.locator(f'[name="{field}"]').fill(value)
    click("Провести")
    for cat in ("Крепёж", "Детали"):
        visit("/catalog?cat=" + cat)
        text("В наличии · 10 шт.")


def b2b():
    visit("/item/FPV-5")
    click("Увеличить")
    click("В корзину")
    visit("/checkout")
    click("Организация")
    click("На согласование")
    click("Руководитель")
    click("Согласовать")
    page.get_by_text("Оформить от компании").click()
    click("Подтвердить заказ")
    text("Счёт №")


def build_robot():
    visit("/ops/production")
    click("Новое задание")
    click("Зарезервировать материалы")
    click("Списать и начать сборку")
    click("Передать на проверку")
    page.locator('[name="batch"]').fill("APRIL")
    page.locator('[name="cost"]').fill("1250")
    click("Принять выпуск")
    text("Партия APRIL")
    visit("/ops/stock")
    row = page.locator("tbody tr").filter(has_text="ROBOT-4").first
    assert row.locator("td").all_text_contents()[1:4] == ["4", "0", "4"]


def tiles():
    visit("/")
    page.locator(".choices a").filter(has_text="3D-печать").click()
    page.locator(".choices a").filter(has_text="Пластик для печати").click()
    page.locator(".choices a").filter(has_text="Чёрный").click()
    page.locator("main h3.muted").filter(has_text="1").first.wait_for(timeout=3000)
    assert page.locator(".product").count() == 1
    page.reload()
    page.locator(".productname").filter(has_text="чёрный").first.wait_for()
    check_width()
    page.locator(".catbutton:visible, .mobileTree:visible").click()
    page.locator(".directory nav button").filter(has_text="Станки ЧПУ").click()
    page.locator(".directory section .textlink").filter(has_text="Фрезерные").click()
    text("2418 Basic")
    assert page.locator(".product").count() == 2


def explore():
    visit("/")
    click("Следующий баннер")
    text("Принтеры и пластик")
    page.locator(".caption a").click()
    page.locator(".product").first.get_by_title("В избранное").click()
    page.locator(".product").first.get_by_title("Сравнить").click()
    page.locator(".product").nth(1).get_by_title("Сравнить").click()
    visit("/compare")
    assert page.locator("th").count() == 3
    page.get_by_role("checkbox").check()
    text("Оранжевый")
    visit("/favorites")
    page.locator(".productname").click()
    page.get_by_text("Чёрный", exact=True).first.click()
    text("Артикул PLA-BLACK-1KG")
    page.locator(".thumbs button").last.click()
    click("Увеличить фотографию")
    page.keyboard.press("Escape")
    check_width()
    visit("/catalog")
    if page.viewport_size["width"] < 900:
        click("Фильтры")
    page.locator(".filters:visible select").first.select_option(label="Станки ЧПУ")
    if page.viewport_size["width"] < 900:
        page.locator("dialog .primary").click()
    text("2418 Basic")
    assert page.locator(".product").count() == 3
    click("Сообщить")
    visit("/account/alerts")
    text("2418 Basic")


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="dist")) as server:
    base = f"http://127.0.0.1:{server.server_port}/#"
    Thread(target=server.serve_forever, daemon=True).start()
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for width in (1440, 390):
            page = browser.new_page(viewport={"width": width, "height": 900})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.set_default_timeout(4000)
            for run in (purchase, complex_order, staff, b2b, build_robot, tiles, explore):
                print(width, run.__name__, flush=True)
                run()
                check_width()
                page.evaluate("localStorage.clear()")
                page.reload()
            page.close()
        browser.close()
    server.shutdown()
    assert not errors, errors
    print("Storefront smoke OK")
