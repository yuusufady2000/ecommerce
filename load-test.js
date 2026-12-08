import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    vus: 30,
    duration: '30s',
};

export default function () {
    const response = http.get(
        'https://ecommerce-1-vfo7.onrender.com/'
    );

    check(response, {
        'Homepage status is 200': (r) => r.status === 200,
    });

    sleep(2);
}