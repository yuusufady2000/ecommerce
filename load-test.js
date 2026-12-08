
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    vus: 50,
    duration: '30s',
};

export default function () {
    const response = http.get(
        'https://YOUR-APP.onrender.com/index'
    );

    check(response, {
        'Homepage status is 200': (r) => r.status === 200,
    });

    sleep(2);
}
