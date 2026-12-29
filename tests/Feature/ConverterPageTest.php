<?php

use Inertia\Testing\AssertableInertia;

it('shows the converter to guests', function () {
    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (AssertableInertia $page) => $page->component('Converter'));
});

it('gives search engines and link previews what they need without JavaScript', function () {
    $this->get(route('home', ['effect' => 'ufo']))
        ->assertSee('<title>Convert images to WebP, AVIF, JPG and PNG - fastimage</title>', escape: false)
        ->assertSee('<meta name="description"', escape: false)
        ->assertSee('<link rel="canonical" href="'.route('home').'">', escape: false)
        ->assertSee(asset('link-preview.png'))
        ->assertDontSee('noindex');

    expect(public_path('link-preview.png'))->toBeFile();
});

it('keeps other pages out of search results', function () {
    $this->get(route('login'))
        ->assertSee('<meta name="robots" content="noindex">', escape: false);
});
