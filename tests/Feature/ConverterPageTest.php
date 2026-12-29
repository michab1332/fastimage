<?php

use Inertia\Testing\AssertableInertia;

it('shows the converter to guests', function () {
    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (AssertableInertia $page) => $page->component('Converter'));
});
