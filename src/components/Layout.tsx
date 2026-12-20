import { Link, NavLink, Outlet } from "react-router";
import { useCart } from "../lib/cart";

export function Layout() {
  const { count } = useCart();

  return (
    <div className="app">
      <header className="header">
        <Link to="/" className="logo">
          KazMed
        </Link>
        <nav className="nav">
          <NavLink to="/" end>
            Главная
          </NavLink>
          <NavLink to="/catalog">Каталог</NavLink>
          <NavLink to="/cart">Корзина ({count})</NavLink>
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
      <footer className="footer">
        KazMed — учебный проект. Товары и цены демонстрационные.
        <br />
        Демо-каталог. Версия 0.1 (базовая)
      </footer>
    </div>
  );
}
