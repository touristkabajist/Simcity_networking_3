// ABOUTME: Simcity 服务组装入口：注册全部业务路由后启动监听。

import { createWorkbenchServer } from '../../sdk/runtime.mjs';
import { registerAppRoute } from './app-route';
import { registerBootRoute } from './boot-route';
import { registerOnboardingRoute } from './onboarding-route';
import { registerProfileRoute } from './profile-route';
import { registerCityRoute } from './city-route';
import { registerChatRoute } from './chat-route';
import { registerMatchRoute } from './match-route';
import { registerModelRoute } from './model-route';
import { registerShopRoute } from './shop-route';
import { registerVipRoute } from './vip-route';
import { registerOrderRoute } from './order-route';
import { registerWalletRoute } from './wallet-route';
import { registerBusinessRoute } from './business-route';

const app = await createWorkbenchServer(import.meta.url);
registerAppRoute(app);
registerBootRoute(app);
registerOnboardingRoute(app);
registerProfileRoute(app);
registerCityRoute(app);
registerChatRoute(app);
registerMatchRoute(app);
registerModelRoute(app);
registerShopRoute(app);
registerVipRoute(app);
registerOrderRoute(app);
registerWalletRoute(app);
registerBusinessRoute(app);
await app.listen();
