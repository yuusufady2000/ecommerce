
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.K6_BASE_URL || 'https://ecommerce-1-vfo7.onrender.com';
const LOGIN = __ENV.K6_LOGIN;
const PASSWORD = __ENV.K6_PASSWORD;

export const options = {
    stages: [
        { duration: '30s', target: 5 },
        { duration: '1m', target: 10 },
        { duration: '30s', target: 0 },
    ],
    thresholds: {
        http_req_failed: ['rate<0.05'],
        http_req_duration: ['p(95)<3000'],
    },
};

export default function () {
    const homepage = http.get(`${BASE_URL}/`);

    check(homepage, {
        'Homepage status is 200': (r) => r.status === 200,
    });

    sleep(1);

    const products = http.get(`${BASE_URL}/products`);

    check(products, {
        'Products page status is 200': (r) => r.status === 200,
    });

    sleep(1);

    const loginPage = http.get(`${BASE_URL}/login`);

    check(loginPage, {
        'Login page status is 200': (r) => r.status === 200,
        'Login page contains CSRF token': (r) => r.body.includes('name="_csrf"'),
    });

    if (!LOGIN || !PASSWORD) {
        return;
    }

    const csrfMatch = loginPage.body.match(
        /name="_csrf"\s+value="([^"]+)"/
    );

    if (!csrfMatch) {
        console.error('CSRF token was not found.');
        return;
    }

    const csrfToken = csrfMatch[1];

    const loginResponse = http.post(
        `${BASE_URL}/login`,
        {
            identifier: LOGIN,
            password: PASSWORD,
            _csrf: csrfToken,
        },
        {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
        }
    );

    check(loginResponse, {
        'Login redirects successfully': (r) => r.status === 200 && r.url.includes('/'),
    });

    sleep(1);

    const profile = http.get(`${BASE_URL}/profile`);

    check(profile, {
        'Authenticated profile page is accessible': (r) => r.status === 200,
    });

    const cart = http.get(`${BASE_URL}/cart`);

    check(cart, {
        'Authenticated cart page is accessible': (r) => r.status === 200,
    });

    sleep(1);
}
