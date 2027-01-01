import { BrowserRouter, Route, Routes } from "react-router";
import { CartProvider } from "./lib/cart";
import { CurrencyProvider } from "./lib/currency";
import { MouseProvider } from "./lib/mouse";
import { PaletteProvider } from "./lib/palette";
import { SidebarProvider } from "./lib/sidebar";
import { ThemeProvider } from "./lib/theme";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Catalog } from "./pages/Catalog";
import { ProductPage } from "./pages/ProductPage";
import { Cart } from "./pages/Cart";
import { About } from "./pages/About";
import { Credits } from "./pages/Credits";
import { NotFound } from "./pages/NotFound";
import { Staff } from "./pages/Staff";
import { Left } from "./pages/Left";
import { I18nProvider } from "./i18n";

export default function App() {
  return (
    <I18nProvider>
    <ThemeProvider>
    <PaletteProvider>
    <MouseProvider>
    <SidebarProvider>
    <CartProvider>
    <CurrencyProvider>
      <BrowserRouter>
        <Routes>
          {/* Кабинет персонала: свой интерфейс, без публичной панели; ссылок на него с сайта нет */}
          <Route path="staff/*" element={<Staff />} />
          {/* Мини-страница «Вход закрыт» (0.51): без Layout, окна входа и консультанта */}
          <Route path="left" element={<Left />} />
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="catalog" element={<Catalog />} />
            <Route path="product/:id" element={<ProductPage />} />
            <Route path="cart" element={<Cart />} />
            <Route path="about" element={<About />} />
            <Route path="credits" element={<Credits />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </CurrencyProvider>
    </CartProvider>
    </SidebarProvider>
    </MouseProvider>
    </PaletteProvider>
    </ThemeProvider>
    </I18nProvider>
  );
}
