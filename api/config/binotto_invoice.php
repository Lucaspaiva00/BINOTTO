<?php

return [
    'issuer' => [
        'name' => env('BINOTTO_INVOICE_NAME', 'J. Binotto SRL'),
        'address' => env('BINOTTO_INVOICE_ADDRESS'),
        'tax' => env('BINOTTO_INVOICE_TAX'),
        'email' => env('BINOTTO_INVOICE_EMAIL'),
        'bank_name' => env('BINOTTO_INVOICE_BANK'),
        'bank_holder' => env('BINOTTO_INVOICE_BANK_HOLDER'),
        'bank_bic' => env('BINOTTO_INVOICE_BIC'),
        'bank_iban' => env('BINOTTO_INVOICE_IBAN'),
    ],
];
