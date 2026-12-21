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
