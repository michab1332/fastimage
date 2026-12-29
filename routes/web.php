<?php

use Illuminate\Support\Facades\Route;

Route::inertia('/', 'Converter', [
    'title' => 'Convert images to WebP, AVIF, JPG and PNG',
    'description' => 'Convert, compress and resize images in your browser, one or many at a time. Nothing is uploaded, there are no ads and you need no account.',
])->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'Dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
